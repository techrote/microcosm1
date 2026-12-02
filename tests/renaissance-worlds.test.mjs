import test from 'node:test';
import assert from 'node:assert/strict';
import { createExperiment, createWorld, restoreWorld, FAMILIES } from '../src/engine/index.mjs';
import { measurePhaseOcean, measureRenaissance } from '../src/engine/renaissance-metrics.mjs';
import { refreshRenaissance } from '../src/engine/renaissance.mjs';
const sum = a => a.reduce((x, y) => x + y, 0);
const near = (a, b, tolerance = 1e-6) => assert.ok(Math.abs(a - b) <= tolerance, `${a} != ${b} (tolerance ${tolerance})`);
const make = (family, overrides = {}) => createWorld(createExperiment(family, { width: 32, height: 28, seed: 4301, ...overrides }));

test('uncoupled phase ocean follows the prescribed intrinsic angular velocity', () => {
  const w = make('phase-ocean', { parameters: { coupling: 0, omega: .5, heterogeneity: .2, dt: .1 } }), before = w.field.slice();
  const expected = Float32Array.from(before, (v, i) => { const q = v + .1 * (.5 + .2 * (2 * w.fields.intrinsic[i] - 1)) / (2 * Math.PI); const z = Math.fround(q - Math.floor(q)); return z === 1 ? 0 : z; });
  w.step(); assert.deepEqual(w.field, expected);
});

test('phase ocean one-step coupling agrees with an independent sine-difference reference', () => {
  const w = make('phase-ocean', { parameters: { dt: .05, coupling: 1.2, phaseLag: .4, anisotropy: .3 } }), p = w.parameters, old = w.field.slice(), expected = new Float32Array(old.length), tau = 2 * Math.PI;
  for (let y = 0; y < w.height; y++) for (let x = 0; x < w.width; x++) {
    const i = y * w.width + x, neighbours = [[(x + w.width - 1) % w.width + y * w.width, (1 + p.anisotropy) / 4], [(x + 1) % w.width + y * w.width, (1 + p.anisotropy) / 4], [((y + w.height - 1) % w.height) * w.width + x, (1 - p.anisotropy) / 4], [((y + 1) % w.height) * w.width + x, (1 - p.anisotropy) / 4]];
    const coupling = neighbours.reduce((a, [j, weight]) => a + weight * Math.sin(tau * (old[j] - old[i]) - p.phaseLag), 0);
    const q = old[i] + p.dt * (p.omega + p.heterogeneity * (2 * w.fields.intrinsic[i] - 1) + p.coupling * coupling) / tau;
    expected[i] = q - Math.floor(q);
  }
  w.step(); for (let i = 0; i < old.length; i++) near(w.field[i], expected[i], 1e-7);
});

test('attractive local phase coupling raises measured coherence relative to uncoupled control', () => {
  const a = make('phase-ocean', { initialization: { kind: 'noise' }, parameters: { heterogeneity: 0, phaseLag: 0 } }), b = restoreWorld(a.snapshot()); b.setParameter('coupling', 0);
  a.step(200); b.step(200);
  assert.ok(measurePhaseOcean(a).localCoherence > measurePhaseOcean(b).localCoherence + .3);
  assert.equal(measurePhaseOcean(a).positiveDefects, measurePhaseOcean(a).negativeDefects);
});

test('uniform phase state preserves coherence and carries the correct phase-lag frequency shift', () => {
  const w = make('phase-ocean', { initialization: { kind: 'synchronized' }, parameters: { heterogeneity: 0, phaseLag: .4 } }); w.step(100);
  assert.ok(w.field.every(x => x === w.field[0])); near(measurePhaseOcean(w).globalOrder, 1, 1e-12);
  near(measurePhaseOcean(w).meanAngularFrequency, w.parameters.omega - w.parameters.coupling * Math.sin(.4), 1e-6);
});

test('derived phase fields cannot be painted and parameter changes refresh them', () => {
  const w = make('phase-ocean'); const old = w.hash();
  for (const channel of ['frequency', 'coherence']) assert.throws(() => w.paint(2, 2, 1, .2, channel));
  assert.equal(w.hash(), old); const before = w.fields.frequency.slice(); w.setParameter('coupling', 0); assert.notDeepEqual(w.fields.frequency, before);
});

test('zero weather feedback reproduces the GENESIS Gray–Scott trajectory exactly', () => {
  for (const kind of ['spots', 'noise', 'ring', 'stripes', 'center']) {
    const a = make('gray-scott', { initialization: { kind } }), b = make('chemical-weather', { initialization: { kind }, parameters: { ...a.parameters, feedback: 0 } });
    a.step(80); b.step(80); assert.deepEqual(a.fields.u, b.fields.u, kind); assert.deepEqual(a.fields.v, b.fields.v, kind);
  }
});

test('coarse resource exchange conserves total resource with irregular edge blocks', () => {
  for (const boundary of ['wrap', 'reflect']) {
    const w = make('chemical-weather', { width: 31, height: 27, boundary, parameters: { blockSize: 7, recharge: 0, uptake: 0, feedback: 0, resourceDiffusion: .2 } });
    const before = sum(w.fields.resource); w.step(100); near(sum(w.fields.resource), before, .001);
    assert.ok(w.fields.resource.every(x => x >= 0 && x <= 1));
  }
});

test('weather coupling is reciprocal: activity consumes resource and resource changes chemistry', () => {
  const a = make('chemical-weather'), noUptake = restoreWorld(a.snapshot()), noFeedback = restoreWorld(a.snapshot());
  noUptake.setParameter('uptake', 0); noFeedback.setParameter('feedback', 0); a.step(100); noUptake.step(100); noFeedback.step(100);
  assert.ok(sum(a.fields.resource) < sum(noUptake.fields.resource)); assert.notDeepEqual(a.fields.v, noFeedback.fields.v);
});

test('coarse-scale parameter edits preserve authoritative fields and exact future continuation', () => {
  const a = make('chemical-weather'); a.step(13); a.paint(5, 5, 3, .1, 'resource'); const old = a.fields.resource.slice();
  a.setParameter('blockSize', 5); assert.deepEqual(a.fields.resource, old); const b = restoreWorld(a.snapshot()); a.step(40); b.step(40); assert.equal(a.hash(), b.hash());
});

test('both continuous-population kernels are positive, normalized and homogeneous', () => {
  const w = make('symbiotic-matter');
  for (const kernel of Object.values(w._symbiotic)) { near(sum(kernel.weights), 1, 1e-12); assert.ok(kernel.weights.every(x => x > 0)); }
  w.fields.a.fill(.2); w.fields.b.fill(.3); refreshRenaissance(w);
  for (const value of w.fields.potential) near(value, .2); for (const value of w.fields.potentialB) near(value, .3);
});

test('continuous-population creation consumes the declared resource quantity', () => {
  const w = make('symbiotic-matter', { parameters: { crossCoupling: 0, competition: 0, mu: .2, muB: .22, resourceCost: 1, recharge: 0, resourceDiffusion: 0 } });
  w.fields.a.fill(.2); w.fields.b.fill(.22); w.fields.resource.fill(.05); const before = sum(w.fields.a) + sum(w.fields.b) + sum(w.fields.resource); w.step();
  const after = sum(w.fields.a) + sum(w.fields.b) + sum(w.fields.resource); near(after, before, .0001);
  near(w.diagnostics.resourceBudget.consumed, .05 * w.field.length, .00001); assert.ok(w.fields.resource.every(x => x <= 1e-7));
});

test('resource-starved continuous populations cannot generate positive mass', () => {
  const w = make('symbiotic-matter', { parameters: { resourceCost: .2, recharge: 0, resourceInitial: 0 } });
  const beforeA = w.fields.a.slice(), beforeB = w.fields.b.slice(); w.step();
  for (let i = 0; i < w.field.length; i++) { assert.ok(w.fields.a[i] <= beforeA[i]); assert.ok(w.fields.b[i] <= beforeB[i]); }
  assert.ok(w.fields.resource.every(x => x === 0));
});

test('nonlocal populations causally influence one another through the coupling', () => {
  const a = make('symbiotic-matter'), b = restoreWorld(a.snapshot()); b.setParameter('crossCoupling', 0); a.step(40); b.step(40);
  assert.notDeepEqual(a.fields.a, b.fields.a); assert.notDeepEqual(a.fields.b, b.fields.b);
  const m = measureRenaissance(a); assert.ok(m.populationA > 0 && m.populationB > 0 && m.coexistence > 0);
});

test('continuous resource budget closes under diffusion and replenishment at both boundaries', () => {
  for (const boundary of ['wrap', 'reflect']) {
    const w = make('symbiotic-matter', { boundary }); w.paint(6, 7, 3, .05, 'resource');
    for (let j = 0; j < 30; j++) { w.step(); assert.ok(Math.abs(w.diagnostics.resourceBudget.residual) < .0001); }
  }
});

test('zero memory feedback is an exact Barkley chemistry control', () => {
  for (const kind of ['spiral', 'wave', 'noise', 'ring', 'spots']) {
    const a = make('barkley', { initialization: { kind } }), b = make('memory-excitable', { initialization: { kind }, parameters: { memoryFeedback: 0 } });
    a.step(50); b.step(50); assert.deepEqual(a.fields.u, b.fields.u, kind); assert.deepEqual(a.fields.v, b.fields.v, kind);
    assert.ok(sum(b.fields.memory) > 0);
  }
});

test('written memory changes later excitation while an ablated feedback path does not', () => {
  const a = make('memory-excitable', { initialization: { kind: 'scar' }, parameters: { memoryFeedback: .3, memoryDecay: 0 } }), b = restoreWorld(a.snapshot()); b.setParameter('memoryFeedback', 0);
  a.step(160); b.step(160); assert.notDeepEqual(a.fields.u, b.fields.u);
  assert.ok(measureRenaissance(a).storedHistory > 0);
});

test('memory stores prior excitation and fades without unexplained spontaneous activation', () => {
  const w = make('memory-excitable'); w.fields.u.fill(0); w.fields.v.fill(0); w.fields.memory.fill(.8); const before = sum(w.fields.memory); w.step(100);
  assert.equal(sum(w.fields.u), 0); assert.equal(sum(w.fields.v), 0); assert.ok(sum(w.fields.memory) < before && sum(w.fields.memory) > 0);
});

test('Renaissance families reject incompatible checkpoint domains and unknown parameters', () => {
  for (const family of ['phase-ocean', 'chemical-weather', 'symbiotic-matter', 'memory-excitable', 'foraging-garden']) {
    const w = make(family), bad = w.snapshot(); const channel = Object.keys(bad.fields).find(x => !['u', 'v'].includes(x)) ?? Object.keys(bad.fields)[0];
    bad.fields[channel][0] = 1.2; assert.throws(() => restoreWorld(bad)); assert.throws(() => w.setParameter('unbounded-power', 1));
    assert.ok(FAMILIES[family].description.length > 20);
  }
});

test('foraging nutrient budget closes with walls at both boundary modes', () => {
  for (const boundary of ['wrap', 'reflect']) {
    const w = make('foraging-garden', { boundary, initialization: { kind: 'labyrinth' }, parameters: { agentCount: 128 } });
    for (let tick = 0; tick < 60; tick++) { w.step(); assert.ok(Math.abs(w.diagnostics.resourceBudget.residual) < .0001); }
    assert.ok(sum(w.fields.intake) > 0);
    const restored = restoreWorld(w.snapshot()); assert.deepEqual(measureRenaissance(w), measureRenaissance(restored));
  }
});

test('foragers avoid walls without tunnelling at the maximum supported speed', () => {
  const w = make('foraging-garden', { width: 32, height: 32, boundary: 'reflect', parameters: { agentCount: 32, speed: 3, wander: 0, mobilityDependence: 0, trailSense: 0, nutrientSense: 0 } });
  w.fields.barrier.fill(0); for (let y = 0; y < 32; y++) w.fields.barrier[y * 32 + 16] = 1;
  w.agents.x.fill(14.5); w.agents.y.fill(15.5); w.agents.angle.fill(0);
  w.step(100); assert.ok(w.agents.x.every(x => x < 16));
  for (let i = 0; i < w.agents.x.length; i++) assert.equal(w.fields.barrier[Math.floor(w.agents.y[i]) * 32 + Math.floor(w.agents.x[i])], 0);
});

test('foraging feedback alters agents and fields in both directions', () => {
  const a = make('foraging-garden', { parameters: { agentCount: 128 } }), noSense = restoreWorld(a.snapshot()), noTrailFeedback = restoreWorld(a.snapshot());
  noSense.setParameter('nutrientSense', 0); noTrailFeedback.setParameter('foodTrail', 0);
  a.step(60); noSense.step(60); noTrailFeedback.step(60);
  assert.notDeepEqual(a.agents.x, noSense.agents.x); assert.notDeepEqual(a.fields.resource, noSense.fields.resource);
  assert.notDeepEqual(a.fields.trail, noTrailFeedback.fields.trail); assert.notDeepEqual(a.agents.x, noTrailFeedback.agents.x);
});

test('closed foraging nutrient supply declines only through recorded consumption', () => {
  const w = make('foraging-garden', { parameters: { agentCount: 128, recharge: 0 } });
  const before = sum(w.fields.resource); let consumed = 0;
  for (let i = 0; i < 100; i++) { w.step(); consumed += w.diagnostics.resourceBudget.consumed; }
  near(sum(w.fields.resource) + consumed, before, .001); assert.ok(sum(w.fields.resource) < before);
});

test('food-dependent trail construction ceases under complete starvation', () => {
  const w = make('foraging-garden', { parameters: { agentCount: 128, recharge: 0, deposit: 0 } });
  w.fields.resource.fill(0); w.fields.supply.fill(0); const oldTrail = sum(w.fields.trail); w.step(60);
  assert.equal(sum(w.fields.intake), 0); assert.equal(sum(w.fields.resource), 0); assert.ok(sum(w.fields.trail) < oldTrail);
});

test('foraging population edits initialize passable positions and continue exactly', () => {
  const w = make('foraging-garden', { initialization: { kind: 'labyrinth' }, parameters: { agentCount: 64 } }); w.step(13); w.setParameter('agentCount', 257);
  for (let i = 0; i < w.agents.x.length; i++) assert.ok(w.fields.barrier[Math.floor(w.agents.y[i]) * w.width + Math.floor(w.agents.x[i])] < .5);
  const b = restoreWorld(JSON.parse(JSON.stringify(w.snapshot()))); w.step(80); b.step(80); assert.equal(w.hash(), b.hash());
});

test('paintBatch exactly matches sequential public paint across every family, channel and boundary', () => {
  const points = [[-1, 4], [2.3, 6.4], [17, 13], [30.5, 27.7], [17, 13], [4, -1]];
  for (const family of Object.keys(FAMILIES)) for (const boundary of ['wrap', 'reflect']) {
    const w = make(family, { boundary, parameters: FAMILIES[family].parameters.agentCount ? { agentCount: 64 } : {} }); w.step(5);
    for (const channel of FAMILIES[family].channels.filter(key => key !== 'potential' && !FAMILIES[family].derivedChannels?.includes(key))) {
      const a = restoreWorld(w.snapshot()), b = restoreWorld(w.snapshot()); let expected = 0;
      for (const [x, y] of points) expected += a.paint(x, y, 3.2, .7, channel);
      const changed = b.paintBatch(points, 3.2, .7, channel); assert.equal(changed, expected, `${family}/${channel}/${boundary}`);
      assert.equal(a.hash(), b.hash(), `${family}/${channel}/${boundary}`); a.step(3); b.step(3); assert.equal(a.hash(), b.hash(), `future ${family}/${channel}/${boundary}`);
    }
  }
});

test('paintBatch validates its complete path before mutation and empty paths preserve state', () => {
  const w = make('symbiotic-matter'), before = w.hash();
  for (const points of [[[2, 3], [NaN, 4]], [[2, 3], null], [[2, 3], [4]], [[2, 3], { x: 1, y: Infinity }], [[2, 3], , [4, 5]], Array.from({ length: 4097 }, () => [2, 3])]) {
    assert.throws(() => w.paintBatch(points, 2, .7)); assert.equal(w.hash(), before);
  }
  assert.throws(() => w.paintBatch([[2, 3]], 2, .7, 'potential')); assert.equal(w.hash(), before);
  assert.equal(w.paintBatch([], 2, .7), 0); assert.equal(w.hash(), before);
  const a = restoreWorld(w.snapshot()); a.paint(2, 3, 2, .7); w.paintBatch([{ x: 2, y: 3 }], 2, .7); assert.equal(w.hash(), a.hash());
});
