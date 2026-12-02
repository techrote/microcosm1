/** Two nonlocal continuous populations with shared, explicitly consumed resource. */
import { latticeIndex, clamp01 } from './rng.mjs';
import { FFTConvolution } from './fft-convolution.mjs';

function radialKernel(world, radius, peak, sigma) {
  const w = world.width, h = world.height, stride = w + 2 * radius, offsets = [], weights = []; let total = 0;
  for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
    const r = Math.hypot(dx, dy) / radius;
    if (r <= 1 && r > 0) { const weight = Math.exp(-.5 * ((r - peak) / sigma) ** 2); offsets.push(dy * stride + dx); weights.push(weight); total += weight; }
  }
  return { radius, stride, offsets: Int32Array.from(offsets), weights: Float64Array.from(weights, v => v / total), padded: new Float32Array(stride * (h + 2 * radius)),
    xMap: Int32Array.from({ length: stride }, (_, x) => latticeIndex(x - radius, w, world.definition.boundary)),
    yMap: Int32Array.from({ length: h + 2 * radius }, (_, y) => latticeIndex(y - radius, h, world.definition.boundary)) };
}

export function prepareSymbioticMatter(world) {
  const p = world.parameters;
  world._symbiotic = {
    a: radialKernel(world, p.radius, .5, .15),
    b: radialKernel(world, Math.max(2, Math.round(p.radius * p.radiusRatio)), .65, .18),
  };
  if (world.definition.numerics?.convolution === 'fft64-v1') for (const kernel of Object.values(world._symbiotic)) kernel.fft = new FFTConvolution(world.width, world.height, kernel);
}

function convolve(world, source, target, kernel) {
  if (kernel.fft) { kernel.fft.convolve(source, target); return; }
  const { width: w, height: h } = world, { radius: r, stride, offsets, weights, padded, xMap, yMap } = kernel;
  for (let y = 0; y < yMap.length; y++) { const from = yMap[y] * w, to = y * stride; for (let x = 0; x < stride; x++) padded[to + x] = source[from + xMap[x]]; }
  for (let y = 0; y < h; y++) {
    const row = (y + r) * stride + r, to = y * w;
    for (let x = 0; x < w; x++) { let value = 0; const at = row + x; for (let q = 0; q < offsets.length; q++) value += padded[at + offsets[q]] * weights[q]; target[to + x] = value; }
  }
}

export function symbioticMatterDerived(world) {
  const f = world.fields, k = world._symbiotic;
  convolve(world, f.a, f.potential, k.a); convolve(world, f.b, f.potentialB, k.b);
}

export function initializeSymbioticMatter(world) {
  const { width: w, height: h, fields: f, parameters: p, definition: d, _rng: rng } = world;
  const density = d.initialization.density, kind = d.initialization.kind, r = p.radius, rand = () => rng.next();
  const blob = (field, cx, cy, radius = r) => {
    for (let yy = Math.floor(cy - radius); yy <= Math.ceil(cy + radius); yy++) for (let xx = Math.floor(cx - radius); xx <= Math.ceil(cx + radius); xx++) {
      const distance = Math.hypot(xx - cx, yy - cy) / radius;
      if (distance <= 1) { const i = latticeIndex(yy, h, d.boundary) * w + latticeIndex(xx, w, d.boundary); field[i] = Math.max(field[i], .85 * Math.exp(-3 * distance * distance)); }
    }
  };
  f.resource.fill(p.resourceInitial);
  if (kind === 'noise' || kind === 'territories') {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, a = density * (.5 + rand()), b = density * (.5 + rand());
      const side = kind === 'territories' ? .5 + .45 * Math.sin(2 * Math.PI * x / w) : .5;
      f.a[i] = clamp01(a * (2 * side)); f.b[i] = clamp01(b * (2 * (1 - side)));
    }
  } else if (kind === 'ring') {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const distance = Math.hypot(x - w / 2, y - h / 2), i = y * w + x;
      f.a[i] = .85 * Math.exp(-.5 * ((distance - r * 1.1) / (r * .25)) ** 2);
      f.b[i] = .65 * Math.exp(-.5 * ((distance - r * 2.6) / (r * .3)) ** 2);
    }
  } else if (kind === 'lattice') {
    for (let y = r * 2, row = 0; y < h; y += r * 3, row++) for (let x = r * 2, col = 0; x < w; x += r * 3, col++) blob((row + col) % 2 ? f.a : f.b, x, y, r);
  } else {
    for (let j = 0; j < Math.max(2, Math.round(w * h * density / (12 * r * r))); j++) blob(j % 2 ? f.a : f.b, rand() * w, rand() * h, r * (.8 + .5 * rand()));
  }
  symbioticMatterDerived(world);
}

export function symbioticMatterStep(world) {
  symbioticMatterDerived(world);
  const { width: w, height: h, parameters: p, _xPrev: xl, _xNext: xr, _yPrev: yu, _yNext: yd } = world;
  const { a, b, resource: resource, potential: pa, potentialB: pb } = world.fields;
  const an = world._buffers.a, bn = world._buffers.b, rn = world._buffers.resource;
  const invA = 1 / (2 * p.sigma * p.sigma), invB = 1 / (2 * p.sigmaB * p.sigmaB);
  let before = 0, after = 0, replenished = 0, consumed = 0, positiveGrowth = 0;
  world.diagnostics.substeps = 1;
  for (let y = 0; y < h; y++) {
    const row = y * w, up = yu[y] * w, down = yd[y] * w;
    for (let x = 0; x < w; x++) {
      const i = row + x, r = resource[i];
      const lap = resource[row + xl[x]] + resource[row + xr[x]] + resource[up + x] + resource[down + x] - 4 * r;
      const refill = p.dt * p.recharge * (1 - r), available = r + p.dt * p.resourceDiffusion * lap + refill;
      const da = pa[i] + p.crossCoupling * pb[i] - p.mu, db = pb[i] + p.crossCoupling * pa[i] - p.muB;
      const growthA = 2 * Math.exp(-da * da * invA) - 1 - p.competition * b[i];
      const growthB = 2 * Math.exp(-db * db * invB) - 1 - p.competition * a[i];
      const proposedA = clamp01(a[i] + p.dt * growthA), proposedB = clamp01(b[i] + p.dt * growthB);
      const positiveA = Math.max(0, proposedA - a[i]), positiveB = Math.max(0, proposedB - b[i]);
      const demand = p.resourceCost * (positiveA + positiveB), fraction = demand > available && demand > 0 ? Math.max(0, available / demand) : 1;
      const cost = demand * fraction;
      const nextA = a[i] + Math.min(0, proposedA - a[i]) + positiveA * fraction;
      const nextB = b[i] + Math.min(0, proposedB - b[i]) + positiveB * fraction;
      const nextR = available - cost;
      if (!(nextA >= -1e-7 && nextA <= 1.0000001 && nextB >= -1e-7 && nextB <= 1.0000001 && nextR >= -1e-7 && nextR <= 1.0000001)) throw new RangeError(`Continuous matter left finite bounds at cell ${i}`);
      an[i] = clamp01(nextA); bn[i] = clamp01(nextB); rn[i] = clamp01(nextR);
      before += r; after += rn[i]; replenished += refill; consumed += cost; positiveGrowth += (positiveA + positiveB) * fraction;
    }
  }
  world.fields.a = an; world.fields.b = bn; world.fields.resource = rn;
  world._buffers.a = a; world._buffers.b = b; world._buffers.resource = resource;
  world.diagnostics.resourceBudget = { before, after, replenished, consumed, positiveGrowth, residual: after - before - replenished + consumed };
  // Potential is the field actually used for this tick's update, as in the
  // historical Lenia implementation. It is recomputed before every next step.
}
