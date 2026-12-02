/** Local Kuramoto–Sakaguchi lattice, with phase represented in turns [0,1). */
import { TAU } from './rng.mjs';
const wrap = value => value - Math.floor(value);

export function preparePhaseOcean(world) {
  const n = world.width * world.height;
  world._phaseSin = new Float64Array(n);
  world._phaseCos = new Float64Array(n);
}

export function initializePhaseOcean(world) {
  const { width: w, height: h, fields: f, parameters: p, definition: d, _rng: rng } = world;
  const kind = d.initialization.kind;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, noise = rng.next();
    f.intrinsic[i] = rng.next();
    let phase;
    if (kind === 'synchronized') phase = .25;
    else if (kind === 'front') phase = x < w / 2 ? .2 + .08 * noise : .7 + .08 * noise;
    else if (kind === 'vortex') phase = Math.atan2(y - h / 2 + .25, x - w / 2 + .25) / TAU;
    else if (kind === 'dipole') {
      phase = (Math.atan2(y - h * .5 + .25, x - w * .32 + .25) - Math.atan2(y - h * .5 + .25, x - w * .68 + .25)) / TAU;
      phase += .05 * (noise - .5);
    } else phase = noise;
    f.phase[i] = Math.min(1 - 2 ** -24, wrap(phase));
  }
  phaseOceanDerived(world);
}

function cacheTrigonometry(world) {
  const phase = world.fields.phase, sin = world._phaseSin, cos = world._phaseCos;
  for (let i = 0; i < phase.length; i++) { sin[i] = Math.sin(TAU * phase[i]); cos[i] = Math.cos(TAU * phase[i]); }
}

/** Rates are in radians per unit model time, not displayed palette units. */
export function phaseAngularRate(world, i, x, y, cosLag = Math.cos(world.parameters.phaseLag), sinLag = Math.sin(world.parameters.phaseLag)) {
  const { width: w, parameters: p, _xPrev: xl, _xNext: xr, _yPrev: yu, _yNext: yd, _phaseSin: s, _phaseCos: c } = world;
  const row = y * w, left = row + xl[x], right = row + xr[x], up = yu[y] * w + x, down = yd[y] * w + x;
  const wx = (1 + p.anisotropy) / 4, wy = (1 - p.anisotropy) / 4;
  const meanSin = wx * (s[left] + s[right]) + wy * (s[up] + s[down]);
  const meanCos = wx * (c[left] + c[right]) + wy * (c[up] + c[down]);
  const sineDifference = meanSin * c[i] - meanCos * s[i];
  const cosineDifference = meanCos * c[i] + meanSin * s[i];
  return p.omega + p.heterogeneity * (2 * world.fields.intrinsic[i] - 1)
    + p.coupling * (sineDifference * cosLag - cosineDifference * sinLag);
}

export function phaseOceanDerived(world) {
  cacheTrigonometry(world);
  const { width: w, height: h, fields: f, parameters: p, _xPrev: xl, _xNext: xr, _yPrev: yu, _yNext: yd, _phaseSin: s, _phaseCos: c } = world;
  const cosLag = Math.cos(p.phaseLag), sinLag = Math.sin(p.phaseLag), bound = Math.max(1e-12, p.omega + p.heterogeneity + p.coupling);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, left = y * w + xl[x], right = y * w + xr[x], up = yu[y] * w + x, down = yd[y] * w + x;
    const ms = s[i] + s[left] + s[right] + s[up] + s[down], mc = c[i] + c[left] + c[right] + c[up] + c[down];
    f.coherence[i] = Math.min(1, Math.hypot(ms, mc) / 5);
    f.frequency[i] = Math.max(0, Math.min(1, .5 + phaseAngularRate(world, i, x, y, cosLag, sinLag) / (2 * bound)));
  }
}

export function phaseOceanStep(world) {
  const { width: w, height: h, parameters: p } = world;
  // Bound a micro-step to 0.125 turns; this is an explicit integration choice,
  // not a theorem of phase-locking or numerical convergence.
  const micro = Math.max(1, Math.ceil(p.dt * (p.omega + p.heterogeneity + p.coupling) / (TAU * .125))), dt = p.dt / micro;
  const cosLag = Math.cos(p.phaseLag), sinLag = Math.sin(p.phaseLag);
  world.diagnostics.substeps = micro;
  for (let k = 0; k < micro; k++) {
    cacheTrigonometry(world);
    const phase = world.fields.phase, next = world._buffers.phase;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, value = wrap(phase[i] + dt * phaseAngularRate(world, i, x, y, cosLag, sinLag) / TAU);
      if (!Number.isFinite(value)) throw new RangeError(`Phase integration produced a nonfinite value at cell ${i}`);
      // Float32 rounding can otherwise represent 1 rather than the equivalent 0.
      const rounded = Math.fround(value); next[i] = rounded === 1 ? 0 : rounded;
    }
    world.fields.phase = next; world._buffers.phase = phase;
  }
  phaseOceanDerived(world);
}
