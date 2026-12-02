/** Recorded numerical sessions, without changing historical World trajectories or hashes. */
import { createWorld, restoreWorld } from './world.mjs';
import { ENGINE_VERSION, FAMILIES } from './metadata.mjs';
import { finite, LIMITS } from './schema.mjs';
import { validateStencil, stampStencil } from './stencils.mjs';

export const SESSION_LIMITS = Object.freeze({ events: 32768, bytes: 32 * 1024 * 1024, historyBytes: 8 * 1024 * 1024, cellTicks: 100_000_000 });
const copy = value => JSON.parse(JSON.stringify(value));
const jsonBytes = value => new TextEncoder().encode(JSON.stringify(value)).byteLength;
function plain(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) throw new TypeError(`${label} must be a plain object`);
}

/** Checkpoint fields are authoritative. Also detects a non-throwing numerical failure. */
export function validateLiveState(world) {
  const family = world.definition.family, n = world.width * world.height;
  finite(world.tick,'live tick',0,Number.MAX_SAFE_INTEGER,true);
  finite(world._rng.state,'live RNG',0,0xffffffff,true);
  for (const name of FAMILIES[family].channels) {
    const field = world.fields[name];
    if (!(field instanceof Float32Array) || field.length !== n) throw new Error(`Invalid live field ${name}`);
    const upper = FAMILIES[family].channelMax?.[name] ?? ((family === 'gray-scott' || family === 'hybrid') && name !== 'trail' ? 4 : 1);
    for (let i = 0; i < n; i++) if (!Number.isFinite(field[i]) || field[i] < 0 || field[i] > upper) throw new Error(`Invalid ${name} at cell ${i}: ${field[i]}`);
  }
  if(family==='life'&&world.field.some(v=>v!==0&&v!==1))throw new Error('Life live cells must remain binary');
  if(family==='cyclic'&&world.field.some(v=>Math.abs(v*(world.parameters.states-1)-Math.round(v*(world.parameters.states-1)))>1e-5))throw new Error('Cyclic live phases must encode integer states');
  if (world.agents) for (const name of ['x', 'y', 'angle']) {
    const field = world.agents[name];
    if (!(field instanceof Float32Array) || field.length !== world.parameters.agentCount) throw new Error(`Invalid live agent ${name}`);
    const upper = name === 'x' ? world.width : name === 'y' ? world.height : 2 * Math.PI + .000001;
    for (const value of field) if (!Number.isFinite(value) || value < 0 || (name === 'angle' ? value > upper : value >= upper)) throw new Error(`Invalid live agent ${name}`);
  }
  return true;
}

function validateEvent(event, origin, endTick) {
  plain(event, 'Intervention');
  finite(event.tick, 'Intervention tick', origin.tick, endTick, true);
  finite(event.time, 'Intervention time', 0, Number.MAX_VALUE);
  if (event.type === 'parameter') {
    if (!Object.hasOwn(FAMILIES[origin.definition.family].parameters, event.key)) throw new Error('Unknown intervention parameter');
    const p = FAMILIES[origin.definition.family].parameters[event.key];
    finite(event.value, `Intervention ${event.key}`, p.min, p.max, p.integer === true);
  } else if (event.type === 'paint') {
    finite(event.x, 'Intervention x', -1_000_000, 1_000_000);
    finite(event.y, 'Intervention y', -1_000_000, 1_000_000);
    finite(event.radius, 'Intervention radius', .25, 128);
    finite(event.value, 'Intervention value', 0, 1);
    if (!FAMILIES[origin.definition.family].channels.includes(event.channel) || event.channel === 'potential' || FAMILIES[origin.definition.family].derivedChannels?.includes(event.channel)) throw new Error('Unknown or derived intervention channel');
  } else if (event.type === 'stencil') {
    finite(event.x, 'Stencil x', -1_000_000, 1_000_000, true); finite(event.y, 'Stencil y', -1_000_000, 1_000_000, true);
    const stencil = validateStencil(event.stencil);
    if (stencil.family !== origin.definition.family || stencil.width > origin.definition.width || stencil.height > origin.definition.height) throw new Error('Stencil intervention does not fit this world');
  } else throw new Error('Unknown intervention type');
}

/** Reuses typed rollback buffers on healthy ticks; reconstructs the solver only on failure. */
export class ExperimentSession {
  constructor(world, { guarded = true } = {}) {
    if (typeof guarded !== 'boolean') throw new TypeError('guarded must be boolean');
    validateLiveState(world);
    this.world = world; this.guarded = guarded; this.status = 'ready'; this.elapsedTime = 0;
    this.timeFromSeed = world.tick === 0; this.events = []; this.lastFailure = null; this._rollback = null;
    this.rebaseHistory();
  }
  _capture() {
    const w = this.world;
    let saved = this._rollback;
    if (!saved || saved.size !== w.width * w.height) saved = { size: w.width * w.height, fields: {}, agents: {} };
    for (const [name, field] of Object.entries(w.fields)) {
      if (saved.fields[name]?.length !== field.length) saved.fields[name] = new Float32Array(field.length);
      saved.fields[name].set(field);
    }
    for (const [name, field] of Object.entries(w.agents || {})) {
      if (saved.agents[name]?.length !== field.length) saved.agents[name] = new Float32Array(field.length);
      saved.agents[name].set(field);
    }
    saved.hasAgents = !!w.agents; saved.definition = w.definition; saved.parameters = { ...w.parameters };
    saved.tick = w.tick; saved.rngState = w._rng.state; saved.time = this.elapsedTime;
    this._rollback = saved; return saved;
  }
  _restore(saved) {
    const checkpoint = {
      schemaVersion: 1, kind: 'checkpoint', engineVersion: ENGINE_VERSION,
      definition: saved.definition, parameters: saved.parameters, tick: saved.tick, rngState: saved.rngState,
      fields: Object.fromEntries(Object.entries(saved.fields).map(([k, v]) => [k, Array.from(v)])),
      ...(saved.hasAgents ? { agents: Object.fromEntries(Object.entries(saved.agents).map(([k, v]) => [k, Array.from(v)])) } : {}),
    };
    const recovered = restoreWorld(checkpoint);
    for (const key of Object.keys(this.world)) if (!Object.hasOwn(recovered, key)) delete this.world[key];
    Object.assign(this.world, recovered);
    this.elapsedTime = saved.time; validateLiveState(this.world);
  }
  step(count = 1) {
    finite(count, 'step count', 0, LIMITS.maxSteps, true);
    if (this.world.tick + count > Number.MAX_SAFE_INTEGER) throw new RangeError('Tick counter overflow');
    if (this.status === 'halted') throw new Error('Session is HALTED. Restore a checkpoint or restart.');
    for (let k = 0; k < count; k++) {
      let saved;
      try {
        validateLiveState(this.world);
        const dt = this.world.parameters.dt ?? 1;
        finite(dt, 'model-time increment', 0, Number.MAX_VALUE);
        if (!Number.isFinite(this.elapsedTime + dt)) throw new Error('Model-time counter overflow');
        saved = this.guarded ? this._capture() : null;
        const expectedTick=this.world.tick+1;this.world.step(1);
        if(this.world.tick!==expectedTick)throw new Error('Step did not advance exactly one semantic tick');
        validateLiveState(this.world); this.elapsedTime += dt; this.status = 'ready';
      } catch (cause) {
        this.status = 'halted'; let recoveryError = null;
        if (saved) try { this._restore(saved); this.status = 'recovered'; } catch (error) { recoveryError = error.message; }
        this.lastFailure = { tick: this.world.tick, message: cause.message, recovered: this.status === 'recovered', recoveryError };
        const error = new Error(this.status === 'recovered'
          ? `Step refused at tick ${this.world.tick}; the last valid state was restored. ${cause.message}`
          : `Session HALTED; no valid rollback is available. ${cause.message}`, { cause });
        error.recovered = this.status === 'recovered'; throw error;
      }
    }
    return this.world;
  }
  _intervene(event, operation) {
    if (this.status === 'halted') throw new Error('Session is HALTED. Restore a checkpoint or restart.');
    if (this.events.length >= SESSION_LIMITS.events) throw new Error('Intervention history is full. Begin a new recording from this checkpoint.');
    const record = { ...event, tick: this.world.tick, time: this.elapsedTime };
    validateEvent(record, this.origin, this.world.tick); validateLiveState(this.world);
    const bytes = jsonBytes(record);
    if (this._historyBytes + bytes > SESSION_LIMITS.historyBytes) throw new Error('Intervention payload exceeds 8 MiB. Begin a new recording from this checkpoint.');
    const saved = this._capture(); let result;
    try { result = operation(); validateLiveState(this.world); }
    catch (cause) { try { this._restore(saved); } catch { this.status = 'halted'; } throw cause; }
    this.events.push(record); this._historyBytes += bytes; this.status = 'ready'; return result;
  }
  setParameter(key, value) { return this._intervene({ type: 'parameter', key, value }, () => this.world.setParameter(key, value)); }
  paint(x, y, radius, value, channel = FAMILIES[this.world.definition.family].defaultChannel) {
    return this._intervene({ type: 'paint', x, y, radius, value, channel }, () => this.world.paint(x, y, radius, value, channel));
  }
  stamp(input, x, y) {
    const stencil = validateStencil(input);
    return this._intervene({type: 'stencil', x, y, stencil}, () => stampStencil(this.world, stencil, {x, y}));
  }
  paintStroke(points,radius,value,channel=FAMILIES[this.world.definition.family].defaultChannel){
    if(this.status==='halted')throw new Error('Session is HALTED. Restore a checkpoint or restart.');
    if(!Array.isArray(points)||points.length>4096)throw new Error('Paint stroke requires at most 4,096 points');
    if(this.events.length+points.length>SESSION_LIMITS.events)throw new Error('Intervention history is full. Begin a new recording from this checkpoint.');
    const records=Array.from(points,p=>({type:'paint',x:p?.x??p?.[0],y:p?.y??p?.[1],radius,value,channel,tick:this.world.tick,time:this.elapsedTime}));
    for(const event of records)validateEvent(event,this.origin,this.world.tick);
    const bytes=records.reduce((sum,event)=>sum+jsonBytes(event),0);
    if(this._historyBytes+bytes>SESSION_LIMITS.historyBytes)throw new Error('Intervention payload exceeds 8 MiB. Begin a new recording from this checkpoint.');
    if(!records.length)return 0;validateLiveState(this.world);const saved=this._capture();let result;
    try{result=this.world.paintBatch?this.world.paintBatch(records,radius,value,channel):records.reduce((n,p)=>n+this.world.paint(p.x,p.y,radius,value,channel),0);validateLiveState(this.world);}
    catch(cause){try{this._restore(saved);}catch{this.status='halted';}throw cause;}
    this.events.push(...records);this._historyBytes+=bytes;this.status='ready';return result;
  }
  rebaseHistory() { this.origin = this.world.snapshot(); this.originTime = this.elapsedTime; this.events = []; this._historyBytes = 0; }
  document({ history = true } = {}) {
    if (this.status === 'halted') throw new Error('A halted invalid state cannot be exported as a continuation session.');
    validateLiveState(this.world);
    return { schema: 'microcosm/session', schemaVersion: 1, kind: 'session',
      checkpoint: this.world.snapshot(), elapsedTime: this.elapsedTime, timeFromSeed: this.timeFromSeed, guarded: this.guarded,
      origin: history ? copy(this.origin) : this.world.snapshot(), originTime: history ? this.originTime : this.elapsedTime,
      events: history ? copy(this.events) : [], finalHash: this.world.hash(), lastFailure: this.lastFailure ? { ...this.lastFailure } : null };
  }
}

export function createSession(definitionOrWorld, options) {
  return new ExperimentSession(typeof definitionOrWorld?.step === 'function' ? definitionOrWorld : createWorld(definitionOrWorld), options);
}

export function restoreSession(input) {
  if (typeof input === 'string') {
    if (input.length > SESSION_LIMITS.bytes || new TextEncoder().encode(input).byteLength > SESSION_LIMITS.bytes) throw new Error('Session exceeds 32 MiB');
    input = JSON.parse(input);
  }
  plain(input, 'Session');
  if (input.schema !== 'microcosm/session' || input.schemaVersion !== 1 || input.kind !== 'session') throw new Error('Unsupported session format');
  finite(input.elapsedTime, 'Session time', 0, Number.MAX_VALUE); finite(input.originTime, 'Recording origin time', 0, input.elapsedTime);
  if (typeof input.timeFromSeed !== 'boolean') throw new Error('Session time origin is missing');
  const world = restoreWorld(input.checkpoint), originWorld = restoreWorld(input.origin), a = world.definition, b = originWorld.definition;
  if (a.family !== b.family || a.width !== b.width || a.height !== b.height || a.seed !== b.seed || a.boundary !== b.boundary || a.numerics?.convolution !== b.numerics?.convolution || originWorld.tick > world.tick) throw new Error('Recording origin belongs to another world or numerical implementation');
  if (!Array.isArray(input.events) || input.events.length > SESSION_LIMITS.events) throw new Error('Invalid intervention history length');
  let lastTick = input.origin.tick, lastTime = input.originTime, historyBytes = 0;
  for (const event of input.events) {
    validateEvent(event, input.origin, world.tick);
    historyBytes += jsonBytes(event);
    if (historyBytes > SESSION_LIMITS.historyBytes) throw new Error('Intervention payload exceeds 8 MiB');
    if (event.tick < lastTick || event.time < lastTime || event.time > input.elapsedTime) throw new Error('Interventions are not chronological');
    lastTick = event.tick; lastTime = event.time;
  }
  if (world.hash() !== input.finalHash) throw new Error('Session checkpoint fingerprint does not match');
  const session = new ExperimentSession(world, { guarded: input.guarded });
  session.elapsedTime = input.elapsedTime; session.timeFromSeed = input.timeFromSeed;
  session.origin = copy(input.origin); session.originTime = input.originTime; session.events = copy(input.events); session._historyBytes = historyBytes; return session;
}

/** Loading checks state integrity; explicit replay separately verifies the recorded history. */
function prepareReplay(input) {
  const saved = restoreSession(input), ticks = saved.world.tick - saved.origin.tick;
  if (saved.world.width * saved.world.height * ticks > SESSION_LIMITS.cellTicks) throw new Error('Replay exceeds the 100 million cell-tick budget. Continue the checkpoint or rebase recording.');
  const session = new ExperimentSession(restoreWorld(saved.origin), { guarded: saved.guarded });
  session.elapsedTime = saved.originTime; session.originTime = saved.originTime; session.timeFromSeed = saved.timeFromSeed;
  return { saved, session, ticks };
}
function applyReplayEvent(session, event) {
  if (session.elapsedTime !== event.time) throw new Error('Intervention model time does not match replay');
  if (event.type === 'parameter') session.setParameter(event.key, event.value);
  else if (event.type === 'stencil') session.stamp(event.stencil, event.x, event.y);
  else session.paint(event.x, event.y, event.radius, event.value, event.channel);
}
function finishReplay(saved, session) {
  if (session.world.hash() !== saved.world.hash() || session.elapsedTime !== saved.elapsedTime) throw new Error('Intervention replay does not reproduce the saved checkpoint and clock');
  return { session, verified: true, cancelled: false, hash: session.world.hash() };
}
export function replaySession(input) {
  const { saved, session } = prepareReplay(input);
  const advance = tick => { while (session.world.tick < tick) session.step(Math.min(LIMITS.maxSteps, tick - session.world.tick)); };
  for (const event of saved.events) {
    advance(event.tick); applyReplayEvent(session, event);
  }
  advance(saved.world.tick);
  return finishReplay(saved, session);
}

/** Independent verification yields between bounded batches; one solver tick remains indivisible. */
export async function replaySessionAsync(input, { shouldStop, onProgress, batchTicks = 8, yieldControl = () => new Promise(resolve => setTimeout(resolve, 0)) } = {}) {
  finite(batchTicks, 'Replay batch ticks', 1, 64, true);
  const { saved, session, ticks } = prepareReplay(input);
  let index = 0;
  while (session.world.tick < saved.world.tick || index < saved.events.length) {
    if (shouldStop?.()) return { session, verified: false, cancelled: true, hash: session.world.hash() };
    const start = performance.now(); let work = 0;
    do {
      if (index < saved.events.length && saved.events[index].tick === session.world.tick) {
        applyReplayEvent(session, saved.events[index++]);
      } else if (session.world.tick < saved.world.tick) session.step(1);
      else break;
      work++;
    } while (work < batchTicks && performance.now() - start < 12);
    await onProgress?.({ completed: session.world.tick - saved.origin.tick, total: ticks, events: index, totalEvents: saved.events.length });
    await yieldControl();
  }
  if (shouldStop?.()) return { session, verified: false, cancelled: true, hash: session.world.hash() };
  return finishReplay(saved, session);
}
