/** Fast Gray–Scott fields coupled reciprocally to a slower block resource. */
import { latticeIndex, TAU, clamp01 } from './rng.mjs';

export function prepareChemicalWeather(world) {
  const { width: w, height: h, parameters: p } = world, block = p.blockSize;
  const width = Math.ceil(w / block), height = Math.ceil(h / block), n = width * height;
  const map = new Int32Array(w * h), count = new Uint32Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const q = Math.floor(y / block) * width + Math.floor(x / block); map[y * w + x] = q; count[q]++;
  }
  world._weather = { width, height, map, count, resource: new Float64Array(n), activity: new Float64Array(n), delta: new Float64Array(n), next: new Float64Array(n) };
}

export function initializeChemicalWeather(world) {
  // The chemical initializer deliberately follows GENESIS arithmetic/order.
  // With feedback disabled, chemistry is a precise control at matching substeps.
  const { width: w, height: h, fields: f, definition: d, parameters: p, _rng: rng } = world;
  const rand = () => rng.next(), n = w * h, small = Math.min(w, h), kind = d.initialization.kind, density = d.initialization.density;
  const disk = (cx, cy, radius) => {
    for (let yy = Math.floor(cy - radius); yy <= Math.ceil(cy + radius); yy++) for (let xx = Math.floor(cx - radius); xx <= Math.ceil(cx + radius); xx++) {
      if (Math.hypot(xx - cx, yy - cy) <= radius) {
        const i = latticeIndex(yy, h, d.boundary) * w + latticeIndex(xx, w, d.boundary);
        f.u[i] = .5 + .02 * rand(); f.v[i] = .24 + .04 * rand();
      }
    }
  };
  f.u.fill(1);
  if (kind === 'noise') for (let i = 0; i < n; i++) { const z = Math.min(.5, density * (.5 + rand())); f.v[i] = z; f.u[i] = 1 - z * 1.8; }
  else if (kind === 'center') disk(w / 2, h / 2, Math.max(3, small * .08));
  else if (kind === 'ring') { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (Math.abs(Math.hypot(x - w / 2, y - h / 2) - small * .22) < 2.5) { const i = y * w + x; f.u[i] = .5; f.v[i] = .26 + .02 * rand(); } }
  else if (kind === 'stripes') { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (Math.sin((x + y * .3) * TAU / 18) > .6) { const i = y * w + x; f.u[i] = .5; f.v[i] = .25 + .02 * rand(); } }
  else for (let k = 0; k < Math.ceil(n * density / 350); k++) disk(rand() * w, rand() * h, 2.5 + rand() * 3.5);
  const c = world._weather;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    c.resource[y * c.width + x] = clamp01(p.resourceInitial + p.resourceContrast * Math.cos(TAU * (x + .5) / c.width) * Math.cos(TAU * (y + .5) / c.height));
  }
  for (let i = 0; i < n; i++) f.resource[i] = c.resource[c.map[i]];
  chemicalWeatherDerived(world);
}

function reduceBlocks(world) {
  const c = world._weather, f = world.fields;
  c.resource.fill(0); c.activity.fill(0);
  for (let i = 0; i < c.map.length; i++) { const q = c.map[i]; c.resource[q] += f.resource[i]; c.activity[q] += f.v[i]; }
  for (let q = 0; q < c.count.length; q++) { c.resource[q] /= c.count[q]; c.activity[q] /= c.count[q]; }
}

export function chemicalWeatherDerived(world) {
  reduceBlocks(world);
  const c = world._weather, f = world.fields;
  // Organization is an inspection channel; unlike resource, it is derived.
  for (let i = 0; i < c.map.length; i++) f.organization[i] = Math.min(1, c.activity[c.map[i]]);
}

function coarseResourceNext(world, dt) {
  const c = world._weather, p = world.parameters, wrap = world.definition.boundary === 'wrap';
  for (let q = 0; q < c.count.length; q++) c.delta[q] = p.recharge * (1 - c.resource[q]) - p.uptake * c.resource[q] * Math.min(4, c.activity[q]);
  // Pairwise flux conserves sum(area * resource), including partial edge blocks.
  // The coefficient is a graph exchange rate, not a claimed physical diffusivity.
  const edge = (a, b) => {
    if (a === b) return;
    const flux = p.resourceDiffusion * Math.min(c.count[a], c.count[b]) * (c.resource[b] - c.resource[a]);
    c.delta[a] += flux / c.count[a]; c.delta[b] -= flux / c.count[b];
  };
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    const q = y * c.width + x;
    if (x + 1 < c.width) edge(q, q + 1); else if (wrap) edge(q, y * c.width);
    if (y + 1 < c.height) edge(q, q + c.width); else if (wrap) edge(q, x);
  }
  for (let q = 0; q < c.count.length; q++) {
    const value = c.resource[q] + dt * c.delta[q];
    if (!(value >= -1e-7 && value <= 1.0000001)) throw new RangeError(`Coarse resource integration left finite bounds at block ${q}`);
    c.next[q] = clamp01(value);
  }
}

export function chemicalWeatherStep(world) {
  const { width: w, height: h, parameters: p, _xPrev: xl, _xNext: xr, _yPrev: yu, _yNext: yd } = world;
  const c = world._weather, wx = .2 * (1 + p.anisotropy), wy = .2 * (1 - p.anisotropy);
  const micro = Math.max(1, Math.ceil(p.dt * Math.max(3, 2 * (p.diffusionU + 1))), Math.ceil(p.dt * (4 * p.resourceDiffusion + p.recharge + 4 * p.uptake) / .8));
  const dt = p.dt / micro; world.diagnostics.substeps = micro;
  for (let k = 0; k < micro; k++) {
    reduceBlocks(world); coarseResourceNext(world, dt);
    const u = world.fields.u, v = world.fields.v, un = world._buffers.u, vn = world._buffers.v, resource = world.fields.resource;
    for (let y = 0; y < h; y++) {
      const row = y * w, up = yu[y] * w, down = yd[y] * w;
      for (let x = 0; x < w; x++) {
        const i = row + x, l = xl[x], r = xr[x], a = u[i], b = v[i], q = c.map[i];
        const lapU = wx * (u[row + l] + u[row + r]) + wy * (u[up + x] + u[down + x]) + .05 * (u[up + l] + u[up + r] + u[down + l] + u[down + r]) - a;
        const lapV = wx * (v[row + l] + v[row + r]) + wy * (v[up + x] + v[down + x]) + .05 * (v[up + l] + v[up + r] + v[down + l] + v[down + r]) - b;
        const feed = Math.max(0, Math.min(.15, world._feedX[x] + p.feedback * (c.resource[q] - .5))), reaction = a * b * b;
        const na = a + dt * (p.diffusionU * lapU - reaction + feed * (1 - a)), nb = b + dt * (p.diffusionV * lapV + reaction - (feed + p.kill) * b);
        if (!(na >= -1e-6 && na <= 4 && nb >= -1e-6 && nb <= 4)) throw new RangeError(`Weather chemistry left finite bounds at cell ${i}`);
        un[i] = Math.max(0, na); vn[i] = Math.max(0, nb); resource[i] = c.next[q];
      }
    }
    world.fields.u = un; world.fields.v = vn; world._buffers.u = u; world._buffers.v = v;
  }
  chemicalWeatherDerived(world);
}
