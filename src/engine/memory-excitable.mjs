/** Barkley-like activation/recovery with an explicit, slowly written history. */
import { latticeIndex } from './rng.mjs';

export function initializeMemoryExcitable(world) {
  const { width: w, height: h, fields: f, definition: d, _rng: rng } = world;
  const kind = d.initialization.kind, density = d.initialization.density, small = Math.min(w, h), rand = () => rng.next();
  if (kind === 'spiral' || kind === 'archipelago') {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; f.u[i] = x < w * .5 ? 1 : 0; f.v[i] = y > h * .5 ? .75 : 0; }
  } else if (kind === 'wave' || kind === 'scar') {
    for (let y = 0; y < h; y++) for (let x = 0; x < Math.max(3, w * .06); x++) f.u[y * w + x] = 1;
  } else if (kind === 'ring') {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dist = Math.hypot(x - w / 2, y - h / 2); f.u[y * w + x] = Math.abs(dist - small * .2) < 2 ? 1 : 0; f.v[y * w + x] = dist < small * .2 - 2 ? .7 : 0; }
  } else if (kind === 'noise') {
    for (let i = 0; i < w * h; i++) { f.u[i] = rand() < density ? 1 : 0; f.v[i] = rand() * .6; }
  } else {
    for (let k = 0; k < Math.ceil(w * h * density / 400); k++) {
      const cx = rand() * w, cy = rand() * h, radius = 3 + rand() * 3;
      for (let yy = Math.floor(cy - radius); yy <= Math.ceil(cy + radius); yy++) for (let xx = Math.floor(cx - radius); xx <= Math.ceil(cx + radius); xx++) if (Math.hypot(xx - cx, yy - cy) <= radius) f.u[latticeIndex(yy, h, d.boundary) * w + latticeIndex(xx, w, d.boundary)] = 1;
    }
  }
  if (kind === 'scar') for (let y = 0; y < h; y++) for (let x = Math.floor(w * .42); x < w * .58; x++) f.memory[y * w + x] = .9;
  if (kind === 'archipelago') for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = Math.sin(x * 2 * Math.PI / (w / 3)) * Math.sin(y * 2 * Math.PI / (h / 3));
    f.memory[y * w + x] = v > .15 ? .8 * (v - .15) / .85 : 0;
  }
}

export function memoryExcitableStep(world) {
  const { width: w, height: h, parameters: p, _xPrev: xl, _xNext: xr, _yPrev: yu, _yNext: yd } = world;
  const diffusion = p.diffusion / (p.dx * p.dx), maxThreshold = Math.max(p.b, Math.min(.6, p.b + Math.max(0, p.memoryFeedback)));
  const reactionBound = 1 + (1 + maxThreshold) / p.a;
  const memoryBound = 4 * p.memoryDiffusion + p.memoryRate + p.memoryDecay;
  const maxDt = Math.min(.2 / (4 * diffusion), .2 * p.epsilon / reactionBound, memoryBound ? .2 / memoryBound : Infinity);
  const micro = Math.ceil(p.dt / maxDt), dt = p.dt / micro; world.diagnostics.substeps = micro;
  for (let k = 0; k < micro; k++) {
    const { u, v, memory: m } = world.fields, un = world._buffers.u, vn = world._buffers.v, mn = world._buffers.memory;
    for (let y = 0; y < h; y++) {
      const row = y * w, up = yu[y] * w, down = yd[y] * w;
      for (let x = 0; x < w; x++) {
        const i = row + x, a = u[i], b = v[i], history = m[i], left = row + xl[x], right = row + xr[x];
        const lapU = u[left] + u[right] + u[up + x] + u[down + x] - 4 * a;
        const lapM = m[left] + m[right] + m[up + x] + m[down + x] - 4 * history;
        const threshold = Math.max(0, Math.min(.6, p.b + p.memoryFeedback * history));
        const na = a + dt * (a * (1 - a) * (a - (b + threshold) / p.a) / p.epsilon + diffusion * lapU);
        const nb = b + dt * (a - b), nm = history + dt * (p.memoryRate * a * (1 - history) - p.memoryDecay * history + p.memoryDiffusion * lapM);
        if (!(na >= -1e-6 && na <= 1.000001 && nb >= -1e-6 && nb <= 1.000001 && nm >= -1e-6 && nm <= 1.000001)) throw new RangeError(`Excitable memory integration left finite bounds at cell ${i}`);
        un[i] = Math.min(1, Math.max(0, na)); vn[i] = Math.min(1, Math.max(0, nb)); mn[i] = Math.min(1, Math.max(0, nm));
      }
    }
    world.fields.u = un; world.fields.v = vn; world.fields.memory = mn;
    world._buffers.u = u; world._buffers.v = v; world._buffers.memory = m;
  }
}
