import test from 'node:test';
import assert from 'node:assert/strict';
import { FAMILIES, createExperiment, createWorld, restoreWorld } from '../src/engine/index.mjs';
import { STENCIL_LIMITS, stencilChannels, captureStencil, validateStencil, transformStencil, stampStencil } from '../src/engine/stencils.mjs';

const make = (family, overrides = {}) => createWorld(createExperiment(family, { width: 32, height: 32, seed: 821,
  parameters: FAMILIES[family].parameters.agentCount ? { agentCount: 64 } : {}, ...overrides }));

test('all-family capture preserves exact writable fields and excludes agents and derived channels', () => {
  for (const family of Object.keys(FAMILIES)) {
    const world = make(family); world.step(9); const before = world.hash();
    const stencil = captureStencil(world, { x: 3, y: 6, width: 5, height: 4 });
    assert.equal(world.hash(), before); assert.equal(stencil.source.stateHash, before);
    assert.deepEqual(stencil.channels, stencilChannels(family)); assert.equal(stencil.agents, undefined);
    for (const [channel, data] of Object.entries(stencil.fields)) for (let y = 0; y < 4; y++) for (let x = 0; x < 5; x++) {
      assert.equal(data[y * 5 + x], world.fields[channel][(y + 6) * world.width + x + 3]);
    }
    assert.deepEqual(validateStencil(JSON.stringify(stencil)), stencil);
    assert.notEqual(stencil.fields[stencil.channels[0]], world.fields[stencil.channels[0]]);
  }
});

test('all-family stamps affect only selected sites, preserve clocks/rules/agents and continue exactly', () => {
  for (const family of Object.keys(FAMILIES)) for (const boundary of ['wrap', 'reflect']) {
    const source = make(family), target = make(family, { seed: 229, boundary }); source.step(7); target.step(13);
    const stencil = captureStencil(source, { x: 3, y: 6, width: 5, height: 4 }), before = target.snapshot(), expected = restoreWorld(before);
    const result = stampStencil(target, stencil, { x: 12, y: 9 });
    assert.equal(result.touchedCells, 20); assert.equal(result.fieldWrites, 20 * stencil.channels.length); assert.equal(result.clippedCells, 0);
    for (const channel of stencil.channels) for (let y = 0; y < 4; y++) for (let x = 0; x < 5; x++) expected.fields[channel][(y + 9) * target.width + x + 12] = stencil.fields[channel][y * 5 + x];
    if (family === 'cyclic') for (let i = 0; i < expected._states.length; i++) expected._states[i] = Math.round(expected.fields.phase[i] * (expected.parameters.states - 1));
    if (result.changedCells) expected._refreshPaint();
    assert.equal(target.hash(), expected.hash()); assert.equal(target.tick, before.tick); assert.equal(target._rng.state, before.rngState);
    assert.deepEqual(target.parameters, before.parameters);
    if (target.agents) for (const key of ['x', 'y', 'angle']) assert.deepEqual(Array.from(target.agents[key]), before.agents[key]);
    const restored = restoreWorld(target.snapshot()); target.step(29); expected.step(29); restored.step(29);
    assert.equal(target.hash(), expected.hash()); assert.equal(target.hash(), restored.hash());
  }
});

test('rectangular rotation and reflection preserve every captured value in the declared order', () => {
  const stencil = captureStencil(make('lenia'), { x: 0, y: 0, width: 3, height: 2 });
  stencil.fields.mass = Array.from(Float32Array.from([.1, .2, .3, .4, .5, .6]));
  const f = values => Array.from(Float32Array.from(values));
  const rotated = transformStencil(stencil, { quarterTurns: 1 });
  assert.equal(rotated.width, 2); assert.equal(rotated.height, 3);
  assert.deepEqual(rotated.fields.mass, f([.4, .1, .5, .2, .6, .3]));
  assert.deepEqual(transformStencil(stencil, { quarterTurns: 2 }).fields.mass, f([.6, .5, .4, .3, .2, .1]));
  assert.deepEqual(transformStencil(stencil, { quarterTurns: 3 }).fields.mass, f([.3, .6, .2, .5, .1, .4]));
  assert.deepEqual(transformStencil(stencil, { flipX: true }).fields.mass, f([.3, .2, .1, .6, .5, .4]));
  assert.deepEqual(transformStencil(stencil, { flipY: true }).fields.mass, f([.4, .5, .6, .1, .2, .3]));
  assert.deepEqual(transformStencil(stencil, { quarterTurns: 1, flipX: true }).fields.mass, f([.6, .3, .5, .2, .4, .1]));
  let fullTurn = stencil; for (let i = 0; i < 4; i++) fullTurn = transformStencil(fullTurn, { quarterTurns: 1 });
  assert.deepEqual(fullTurn, stencil);
});

test('wrapping and clipping touch distinct, exactly counted destination sites', () => {
  const stencil = captureStencil(make('lenia'), { x: 0, y: 0, width: 3, height: 2 });
  stencil.fields.mass = Array.from(Float32Array.from([.1, .2, .3, .4, .5, .6]));
  for (const boundary of ['wrap', 'reflect']) {
    const world = make('lenia', { boundary }); world.fields.mass.fill(0); world._refreshPaint();
    const counts = stampStencil(world, stencil, { x: 31, y: 31 });
    assert.equal(counts.touchedCells, boundary === 'wrap' ? 6 : 1); assert.equal(counts.changedCells, counts.touchedCells);
    assert.equal(counts.clippedCells, boundary === 'wrap' ? 0 : 5); assert.equal(world.fields.mass[1023], Math.fround(.1));
    assert.equal(world.fields.mass[0], boundary === 'wrap' ? Math.fround(.5) : 0);
    assert.equal([...world.fields.mass].filter(value => value !== 0).length, counts.touchedCells);
  }
  const clipped = make('lenia', { boundary: 'reflect' }); clipped.fields.mass.fill(0); clipped._refreshPaint();
  assert.equal(stampStencil(clipped, stencil, { x: -1, y: -1 }).touchedCells, 2);
  assert.equal(clipped.fields.mass[0], Math.fround(.5)); assert.equal(clipped.fields.mass[1], Math.fround(.6));
});

test('invalid, sparse, derived, incompatible and oversized inputs leave the target unchanged', () => {
  const world = make('lenia'), stencil = captureStencil(world, { x: 1, y: 2, width: 3, height: 2 }), hash = world.hash();
  const mutations = [s => s.fields.mass[5] = NaN, s => s.fields.mass[0] = -1, s => s.fields.mass[0] = 1.01,
    s => s.width = 129, s => s.height = 0, s => s.fields.mass.pop(), s => s.fields.mass = Array(6),
    s => s.channels.push('mass'), s => { s.channels = Array(1); s.fields = {}; },
    s => { s.channels = ['potential']; s.fields = { potential: Array(6).fill(0) }; },
    s => s.agents = {}, s => s.engineVersion = 'future', s => s.schemaVersion = 2, s => s.family = '__proto__'];
  for (const mutate of mutations) {
    const invalid = structuredClone(stencil); mutate(invalid);
    assert.throws(() => stampStencil(world, invalid, { x: 0, y: 0 })); assert.equal(world.hash(), hash);
  }
  for (const x of [NaN, Infinity, .5, 1000001]) { assert.throws(() => stampStencil(world, stencil, { x, y: 0 })); assert.equal(world.hash(), hash); }
  const larger = captureStencil(make('lenia', { width: 64 }), { x: 0, y: 0, width: 33, height: 2 });
  assert.throws(() => stampStencil(world, larger, { x: 0, y: 0 }), /fit/); assert.equal(world.hash(), hash);
  assert.throws(() => validateStencil(' '.repeat(STENCIL_LIMITS.bytes + 1)), /4 MiB/);
  assert.throws(() => captureStencil(world, { x: 31, y: 31, width: 2, height: 2 })); assert.equal(world.hash(), hash);
  const cyclic = make('cyclic'), discrete = captureStencil(cyclic, { x: 0, y: 0, width: 3, height: 2 }); cyclic.setParameter('states', 3);
  const before = cyclic.hash(); assert.throws(() => stampStencil(cyclic, discrete, { x: 0, y: 0 }), /state count/); assert.equal(cyclic.hash(), before);
});

test('idempotent and fully clipped stamps preserve the exact prior observable state', () => {
  for (const family of Object.keys(FAMILIES)) {
    const world = make(family, { boundary: 'reflect' }); world.step(17);
    const stencil = captureStencil(world, { x: 3, y: 6, width: 5, height: 4 }), hash = world.hash();
    const result = stampStencil(world, stencil, { x: 3, y: 6 });
    assert.equal(result.touchedCells, 20); assert.equal(result.changedCells, 0); assert.equal(world.hash(), hash);
    const outside = stampStencil(world, stencil, { x: -100, y: -100 });
    assert.equal(outside.touchedCells, 0); assert.equal(outside.clippedCells, 20); assert.equal(world.hash(), hash);
  }
});

test('weather stamps preserve fine resource outside the patch and mix conservatively only on the next tick', () => {
  const world = make('chemical-weather', { width: 35, height: 29, parameters: { blockSize: 8, recharge: 0, uptake: 0, resourceDiffusion: 0 } });
  world.fields.resource.fill(.25); world._refreshPaint();
  const stencil = captureStencil(world, { x: 0, y: 0, width: 3, height: 2, channels: ['resource'] }); stencil.fields.resource.fill(.75);
  const before = world.snapshot(), result = stampStencil(world, stencil, { x: 7, y: 7 });
  assert.equal(result.touchedCells, 6);
  for (let y = 0; y < world.height; y++) for (let x = 0; x < world.width; x++) assert.equal(world.fields.resource[y * world.width + x], x >= 7 && x <= 9 && y >= 7 && y <= 8 ? .75 : before.fields.resource[y * world.width + x]);
  const mass = world.fields.resource.reduce((a, b) => a + b, 0), restored = restoreWorld(world.snapshot());
  world.step(); restored.step(); assert.equal(world.hash(), restored.hash());
  assert.ok(Math.abs(world.fields.resource.reduce((a, b) => a + b, 0) - mass) < 1e-4);
  assert.equal(world.fields.resource[0], .25 + .5 / 64);
  assert.equal(world.fields.resource[8], .25 + 1 / 64);
  assert.equal(world.fields.resource[8 * world.width], .25 + .5 / 64);
});

test('stamping selected chemistry fields preserves their coupled partners without scalar-brush side effects', () => {
  for (const family of ['gray-scott', 'barkley', 'memory-excitable']) {
    const world = make(family), channel = family === 'gray-scott' ? 'v' : 'u', partner = channel === 'v' ? 'u' : 'v';
    world.fields[partner].fill(.23);
    const stencil = captureStencil(world, { x: 0, y: 0, width: 2, height: 2, channels: [channel] }); stencil.fields[channel].fill(.81);
    const before = world.fields[partner].slice(); stampStencil(world, stencil, { x: 10, y: 10 });
    assert.deepEqual(world.fields[partner], before); assert.equal(world.fields[channel][10 * world.width + 10], Math.fround(.81));
  }
  const world = make('chemical-weather'), stencil = captureStencil(world, { x: 0, y: 0, width: 1, height: 1, channels: ['u'] });
  stencil.fields.u[0] = 2.5; stampStencil(world, stencil, { x: 2, y: 2 });
  assert.equal(restoreWorld(world.snapshot()).fields.u[2 * world.width + 2], 2.5);
});

test('stencils cross direct and FFT authoring modes while retaining the destination implementation', () => {
  for (const family of ['lenia', 'symbiotic-matter']) {
    const source = make(family), target = make(family, { numerics: { schemaVersion: 1, convolution: 'fft64-v1' } });
    source.step(31); target.step(17);
    const stencil = transformStencil(captureStencil(source, { x: 4, y: 4, width: 11, height: 9 }), { quarterTurns: 1, flipY: true });
    let refreshes = 0; const refresh = target._refreshPaint.bind(target); target._refreshPaint = () => { refreshes++; refresh(); };
    stampStencil(target, stencil, { x: 18, y: 20 }); assert.equal(refreshes, 1);
    assert.equal(target.definition.schemaVersion, 2); assert.equal(target.definition.numerics.convolution, 'fft64-v1');
    const resumed = restoreWorld(JSON.parse(JSON.stringify(target.snapshot()))); target.step(43); resumed.step(43); assert.equal(target.hash(), resumed.hash());
  }
});
