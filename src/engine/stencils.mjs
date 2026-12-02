/** Bounded, explicitly authored field arrangements. No agents or rules are copied. */
import { ENGINE_VERSION, FAMILIES } from './metadata.mjs';
import { finite, validateParameters } from './schema.mjs';
import { latticeIndex } from './rng.mjs';

export const STENCIL_LIMITS = Object.freeze({ width: 128, height: 128, cells: 16384, bytes: 4 * 1024 * 1024 });
const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value)
  && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const text = (value, fallback, max, name) => {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || value.length > max) throw new TypeError(`${name} must be a string of at most ${max} characters`);
  return value;
};
export function stencilChannels(family) {
  if (typeof family !== 'string' || !Object.hasOwn(FAMILIES, family)) throw new RangeError('Unknown stencil family');
  const info = FAMILIES[family];
  return info.channels.filter(channel => channel !== 'potential' && !info.derivedChannels?.includes(channel));
}
function upperBound(family, channel) {
  return FAMILIES[family].channelMax?.[channel] ?? ((family === 'gray-scott' || family === 'hybrid') && channel !== 'trail' ? 4 : 1);
}
function checkedSource(input, family) {
  if (input === undefined) return undefined;
  if (!plain(input) || !plain(input.region)) throw new TypeError('Stencil source must contain a capture region');
  if (typeof input.stateHash !== 'string' || !/^[0-9a-f]{16}$/.test(input.stateHash)) throw new RangeError('Stencil source fingerprint is invalid');
  const width = finite(input.width, 'source.width', 16, 512, true), height = finite(input.height, 'source.height', 16, 512, true);
  const region = {
    x: finite(input.region.x, 'source.region.x', 0, width - 1, true), y: finite(input.region.y, 'source.region.y', 0, height - 1, true),
    width: finite(input.region.width, 'source.region.width', 1, Math.min(width, STENCIL_LIMITS.width), true),
    height: finite(input.region.height, 'source.region.height', 1, Math.min(height, STENCIL_LIMITS.height), true),
  };
  if (region.x + region.width > width || region.y + region.height > height) throw new RangeError('Stencil capture region exceeds source bounds');
  if (!['wrap', 'reflect'].includes(input.boundary)) throw new RangeError('Stencil source boundary is invalid');
  const numericalMode = input.numericalMode ?? 'direct';
  if (!['direct', 'fft64-v1'].includes(numericalMode)) throw new RangeError('Stencil source numerical mode is invalid');
  return { stateHash: input.stateHash, tick: finite(input.tick, 'source.tick', 0, Number.MAX_SAFE_INTEGER, true),
    seed: finite(input.seed, 'source.seed', 0, 0xffffffff, true), width, height, boundary: input.boundary, numericalMode, region,
    parameters: validateParameters(family, input.parameters) };
}

export function validateStencil(input) {
  if (typeof input === 'string') {
    if (input.length > STENCIL_LIMITS.bytes || new TextEncoder().encode(input).length > STENCIL_LIMITS.bytes) throw new RangeError('Stencil file exceeds 4 MiB');
    input = JSON.parse(input);
  }
  if (!plain(input)) throw new TypeError('Stencil must be an object');
  const allowed = ['schema', 'schemaVersion', 'engineVersion', 'family', 'name', 'description', 'width', 'height', 'channels', 'fields', 'encoding', 'source'];
  if (Object.keys(input).some(key => !allowed.includes(key))) throw new RangeError('Unknown stencil property');
  if (input.schema !== 'microcosm/field-stencil' || input.schemaVersion !== 1 || input.engineVersion !== ENGINE_VERSION) throw new RangeError('Unsupported field stencil format or engine version');
  const family = input.family, writable = stencilChannels(family);
  const width = finite(input.width, 'stencil.width', 1, STENCIL_LIMITS.width, true), height = finite(input.height, 'stencil.height', 1, STENCIL_LIMITS.height, true), length = width * height;
  if (!Array.isArray(input.channels) || !input.channels.length || input.channels.length > writable.length || new Set(input.channels).size !== input.channels.length
      || input.channels.some(channel => !writable.includes(channel))) throw new RangeError('Stencil channels must name distinct writable fields');
  const channels = writable.filter(channel => input.channels.includes(channel));
  if (channels.length !== input.channels.length) throw new RangeError('Stencil channels must be dense and writable');
  if (!plain(input.fields) || Object.keys(input.fields).length !== channels.length || Object.keys(input.fields).some(key => !channels.includes(key))) throw new RangeError('Stencil field set does not match its channels');
  let encoding;
  if (family === 'cyclic') {
    if (!plain(input.encoding) || Object.keys(input.encoding).some(key => key !== 'states')) throw new RangeError('Cyclic stencils require an explicit state-count encoding');
    encoding = { states: finite(input.encoding.states, 'encoding.states', FAMILIES.cyclic.parameters.states.min, FAMILIES.cyclic.parameters.states.max, true) };
  } else if (input.encoding !== undefined) throw new RangeError('This stencil family does not use a discrete encoding');
  const fields = {};
  for (const channel of channels) {
    const data = input.fields[channel]; if (!Array.isArray(data) || data.length !== length) throw new RangeError(`Stencil field ${channel} must contain ${length} values`);
    fields[channel] = Array.from(data, value => {
      finite(value, `stencil.fields.${channel}`, 0, upperBound(family, channel));
      if (family === 'life' && value !== 0 && value !== 1) throw new RangeError('Life stencil cells must be binary');
      if (family === 'cyclic' && Math.abs(value * (encoding.states - 1) - Math.round(value * (encoding.states - 1))) > 1e-5) throw new RangeError('Cyclic stencil phase does not encode a state');
      return Math.fround(value);
    });
  }
  const source = checkedSource(input.source, family);
  if (family === 'cyclic' && source && source.parameters.states !== encoding.states) throw new RangeError('Cyclic stencil encoding disagrees with its capture source');
  const normalized = { schema: 'microcosm/field-stencil', schemaVersion: 1, engineVersion: ENGINE_VERSION, family,
    name: text(input.name, `${FAMILIES[family].name} stencil`, 160, 'Stencil name'), description: text(input.description, '', 2000, 'Stencil description'),
    width, height, channels, fields, ...(encoding ? { encoding } : {}), ...(source ? { source } : {}) };
  if (new TextEncoder().encode(JSON.stringify(normalized)).length > STENCIL_LIMITS.bytes) throw new RangeError('Stencil payload exceeds 4 MiB');
  return normalized;
}

export function serializeStencil(input) { return JSON.stringify(validateStencil(input)); }

export function captureStencil(world, options = {}) {
  if (!plain(options)) throw new TypeError('Capture options must be an object');
  const family = world.definition.family, writable = stencilChannels(family);
  const width = finite(options.width, 'capture.width', 1, Math.min(world.width, STENCIL_LIMITS.width), true);
  const height = finite(options.height, 'capture.height', 1, Math.min(world.height, STENCIL_LIMITS.height), true);
  const x = finite(options.x, 'capture.x', 0, world.width - width, true), y = finite(options.y, 'capture.y', 0, world.height - height, true);
  const channels = options.channels ?? writable;
  if (!Array.isArray(channels) || !channels.length || channels.some(channel => !writable.includes(channel)) || new Set(channels).size !== channels.length
      || writable.filter(channel => channels.includes(channel)).length !== channels.length) throw new RangeError('Capture channels must be distinct writable fields');
  const fields = {};
  for (const channel of channels) {
    const field = world.fields[channel]; if (!(field instanceof Float32Array) || field.length !== world.width * world.height) throw new Error(`Invalid source field ${channel}`);
    const data = new Array(width * height);
    for (let row = 0; row < height; row++) for (let col = 0; col < width; col++) data[row * width + col] = field[(y + row) * world.width + x + col];
    fields[channel] = data;
  }
  return validateStencil({ schema: 'microcosm/field-stencil', schemaVersion: 1, engineVersion: ENGINE_VERSION, family,
    name: options.name, description: options.description, width, height, channels, fields,
    ...(family === 'cyclic' ? { encoding: { states: world.parameters.states } } : {}),
    source: { stateHash: world.hash(), tick: world.tick, seed: world.definition.seed, width: world.width, height: world.height,
      boundary: world.definition.boundary, numericalMode: world.definition.numerics?.convolution ?? 'direct', parameters: { ...world.parameters }, region: { x, y, width, height } } });
}

/** Flip in the source axes, then rotate clockwise in quarter turns. */
export function transformStencil(input, { quarterTurns = 0, flipX = false, flipY = false } = {}) {
  const stencil = validateStencil(input);
  finite(quarterTurns, 'quarterTurns', 0, 3, true);
  if (typeof flipX !== 'boolean' || typeof flipY !== 'boolean') throw new TypeError('Stencil reflections must be booleans');
  const w = stencil.width, h = stencil.height, width = quarterTurns % 2 ? h : w, height = quarterTurns % 2 ? w : h;
  const fields = Object.fromEntries(stencil.channels.map(channel => [channel, new Array(w * h)]));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = flipX ? w - 1 - x : x, sy = flipY ? h - 1 - y : y;
    let tx = sx, ty = sy;
    if (quarterTurns === 1) { tx = h - 1 - sy; ty = sx; }
    else if (quarterTurns === 2) { tx = w - 1 - sx; ty = h - 1 - sy; }
    else if (quarterTurns === 3) { tx = sy; ty = w - 1 - sx; }
    for (const channel of stencil.channels) fields[channel][ty * width + tx] = stencil.fields[channel][y * w + x];
  }
  return { ...stencil, width, height, fields };
}

/** Input errors are atomic. Guarded sessions contain unexpected refresh failures. */
export function stampStencil(world, input, { x, y } = {}) {
  const stencil = validateStencil(input), family = world.definition.family;
  if (stencil.family !== family) throw new RangeError('Stencil family does not match the target world');
  if (stencil.width > world.width || stencil.height > world.height) throw new RangeError('Stencil dimensions must fit the target world');
  finite(x, 'stamp.x', -1000000, 1000000, true); finite(y, 'stamp.y', -1000000, 1000000, true);
  if (family === 'cyclic' && stencil.encoding.states !== world.parameters.states) throw new RangeError('Cyclic stencil state count does not match the target rules');
  if (typeof world._refreshPaint !== 'function') throw new TypeError('Target world cannot refresh derived fields');
  for (const channel of stencil.channels) if (!(world.fields[channel] instanceof Float32Array) || world.fields[channel].length !== world.width * world.height) throw new Error(`Invalid target field ${channel}`);
  if (family === 'cyclic' && (!(world._states instanceof Uint8Array) || world._states.length !== world.width * world.height)) throw new Error('Invalid cyclic target state');
  const wrap = world.definition.boundary === 'wrap';
  if (!wrap && world.definition.boundary !== 'reflect') throw new RangeError('Unknown target boundary');
  let touchedCells = 0, changedCells = 0;
  for (let sy = 0; sy < stencil.height; sy++) for (let sx = 0; sx < stencil.width; sx++) {
    const tx = x + sx, ty = y + sy;
    if (!wrap && (tx < 0 || tx >= world.width || ty < 0 || ty >= world.height)) continue;
    const index = latticeIndex(ty, world.height, world.definition.boundary) * world.width + latticeIndex(tx, world.width, world.definition.boundary);
    const source = sy * stencil.width + sx; let changed = false;
    for (const channel of stencil.channels) {
      const value = stencil.fields[channel][source]; changed ||= world.fields[channel][index] !== value; world.fields[channel][index] = value;
    }
    if (family === 'cyclic') world._states[index] = Math.round(world.fields.phase[index] * (world.parameters.states - 1));
    touchedCells++; changedCells += changed;
  }
  if (changedCells) world._refreshPaint();
  return { touchedCells, changedCells, fieldWrites: touchedCells * stencil.channels.length, clippedCells: stencil.width * stencil.height - touchedCells };
}
