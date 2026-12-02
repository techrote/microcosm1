/** Reciprocal, resource-dependent trail agents with explicit environmental walls. */
import { latticeIndex, modulo, TAU } from './rng.mjs';
const sample = (world, x, y) => latticeIndex(Math.floor(y), world.height, world.definition.boundary) * world.width + latticeIndex(Math.floor(x), world.width, world.definition.boundary);

export function initializeForagers(world, start = 0) {
  const { width: w, height: h, agents, fields, _rng: rng } = world;
  let fallback = -1;
  for (let i = 0; i < fields.barrier.length; i++) if (fields.barrier[i] < .5) { fallback = i; break; }
  if (fallback < 0) throw new RangeError('Forager initialization requires a passable cell');
  for (let j = start; j < agents.x.length; j++) {
    let x, y, i;
    for (let attempt = 0; attempt < 32; attempt++) {
      x = rng.next() * w; y = rng.next() * h; i = Math.floor(y) * w + Math.floor(x);
      if (fields.barrier[i] < .5) break;
      if (attempt === 31) { x = fallback % w + .5; y = Math.floor(fallback / w) + .5; i = fallback; }
    }
    agents.x[j] = Math.min(w - 1e-4, x); agents.y[j] = Math.min(h - 1e-4, y); agents.angle[j] = rng.next() * TAU;
    fields.trail[i] += .015 * (1 - fields.trail[i]);
  }
}

export function initializeForagingGarden(world) {
  const { width: w, height: h, fields: f, parameters: p, definition: d, _rng: rng } = world;
  const kind = d.initialization.kind, small = Math.min(w, h);
  const sites = kind === 'springs' ? [[.18, .2], [.74, .16], [.5, .5], [.22, .79], [.8, .77]]
    : kind === 'islands' ? [[.22, .3], [.78, .32], [.5, .76]] : [[.12, .15], [.85, .85], [.15, .85], [.85, .15]];
  const radius = small * (kind === 'islands' ? .14 : .07);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; let supply = 0;
    for (const [sx, sy] of sites) { const distance = Math.hypot(x - sx * w, y - sy * h); supply = Math.max(supply, Math.exp(-.5 * (distance / radius) ** 2)); }
    if (kind === 'noise') supply *= .4 + .6 * rng.next();
    if (kind === 'labyrinth') {
      const period = Math.max(5, Math.floor(w / 7)), column = Math.floor(x / period), offset = x % period;
      const gapY = (column % 2 ? .25 : .75) * h;
      if (offset < 2 && column > 0 && column < 7 && Math.abs(y - gapY) > h * .12) f.barrier[i] = 1;
    }
    f.supply[i] = f.barrier[i] ? 0 : supply;
    f.resource[i] = f.barrier[i] ? 0 : p.resourceInitial + (1 - p.resourceInitial) * supply;
  }
  initializeForagers(world);
}

export function foragingGardenStep(world) {
  const { width: w, height: h, parameters: p, fields: f, agents: a, _rng: rng, _xPrev: xl, _xNext: xr, _yPrev: yu, _yNext: yd } = world;
  const counts = world._deposits, wrap = world.definition.boundary === 'wrap'; counts.fill(0);
  const score = i => f.barrier[i] >= .5 ? -1e6 : p.trailSense * f.trail[i] + p.nutrientSense * f.resource[i];
  let blockedMoves = 0, distanceMoved = 0;
  for (let j = 0; j < a.x.length; j++) {
    let x = a.x[j], y = a.y[j], theta = a.angle[j];
    const forward = score(sample(world, x + Math.cos(theta) * p.sensorDistance, y + Math.sin(theta) * p.sensorDistance));
    const left = score(sample(world, x + Math.cos(theta - p.sensorAngle) * p.sensorDistance, y + Math.sin(theta - p.sensorAngle) * p.sensorDistance));
    const right = score(sample(world, x + Math.cos(theta + p.sensorAngle) * p.sensorDistance, y + Math.sin(theta + p.sensorAngle) * p.sensorDistance));
    if (forward < left && forward < right) theta += (rng.next() < .5 ? -1 : 1) * p.turnAngle;
    else if (left > right && left > forward) theta -= p.turnAngle;
    else if (right > left && right > forward) theta += p.turnAngle;
    theta += (rng.next() - .5) * 2 * p.wander;
    const speed = p.speed * (1 - p.mobilityDependence * (1 - f.resource[sample(world, x, y)]));
    // Half-cell traversal prevents a one-cell wall being tunneled at high speed.
    const pieces = Math.max(1, Math.ceil(speed * 2)), distance = speed / pieces;
    for (let piece = 0; piece < pieces; piece++) {
      let nx = x + Math.cos(theta) * distance, ny = y + Math.sin(theta) * distance;
      if (wrap) { nx = modulo(nx, w); ny = modulo(ny, h); }
      else {
        if (nx < 0 || nx >= w) { nx = nx < 0 ? -nx : 2 * w - nx; theta = Math.PI - theta; }
        if (ny < 0 || ny >= h) { ny = ny < 0 ? -ny : 2 * h - ny; theta = -theta; }
        nx = Math.min(w - 1e-4, Math.max(0, nx)); ny = Math.min(h - 1e-4, Math.max(0, ny));
      }
      if (f.barrier[sample(world, nx, ny)] >= .5) { theta += Math.PI * (.8 + .4 * rng.next()); blockedMoves++; break; }
      x = nx; y = ny; distanceMoved += distance;
    }
    a.x[j] = Math.min(w - 1e-4, Math.max(0, x)); a.y[j] = Math.min(h - 1e-4, Math.max(0, y)); a.angle[j] = modulo(theta, TAU);
    counts[Math.floor(a.y[j]) * w + Math.floor(a.x[j])]++;
  }
  const tn = world._buffers.trail, rn = world._buffers.resource; let before = 0, after = 0, replenished = 0, consumed = 0;
  for (let y = 0; y < h; y++) {
    const row = y * w, up = yu[y] * w, down = yd[y] * w;
    for (let x = 0; x < w; x++) {
      const i = row + x, resource = f.resource[i], trail = f.trail[i]; before += resource;
      f.activity[i] = 1 - Math.exp(-counts[i]);
      if (f.barrier[i] >= .5) { rn[i] = resource; tn[i] = 0; f.intake[i] = 0; after += resource; continue; }
      let lapR = 0, lapT = 0;
      for (const q of [row + xl[x], row + xr[x], up + x, down + x]) if (f.barrier[q] < .5) { lapR += f.resource[q] - resource; lapT += f.trail[q] - trail; }
      const diffused = resource + .25 * p.resourceDiffusion * lapR;
      const refill = p.recharge * f.supply[i] * (1 - diffused), available = diffused + refill;
      const eaten = available * (1 - Math.exp(-p.consumption * counts[i]));
      f.intake[i] = eaten;
      const trailBase = (trail + .25 * p.trailDiffusion * lapT) * (1 - p.decay);
      const reinforcement = 1 - Math.exp(-(p.deposit * counts[i] + p.foodTrail * eaten));
      const nextTrail = trailBase + (1 - trailBase) * reinforcement, nextResource = available - eaten;
      if (!(nextTrail >= -1e-7 && nextTrail <= 1.0000001 && nextResource >= -1e-7 && nextResource <= 1.0000001)) throw new RangeError(`Foraging field left finite bounds at cell ${i}`);
      tn[i] = Math.min(1, Math.max(0, nextTrail)); rn[i] = Math.min(1, Math.max(0, nextResource));
      after += rn[i]; replenished += refill; consumed += eaten;
    }
  }
  const oldTrail = f.trail, oldResource = f.resource; f.trail = tn; f.resource = rn; world._buffers.trail = oldTrail; world._buffers.resource = oldResource;
  world.diagnostics.substeps = 1;
  world.diagnostics.resourceBudget = { before, after, replenished, consumed, residual: after - before - replenished + consumed };
  world.diagnostics.foraging = { blockedMoves, distanceMoved, consumed, meanIntake: consumed / a.x.length };
}
