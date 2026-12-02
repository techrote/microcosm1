import test from 'node:test';
import assert from 'node:assert/strict';
import { createExperiment, createWorld, restoreWorld } from '../src/engine/index.mjs';
import { createQualityDiversity, runQualityDiversity, evaluateQualityCandidate, validateQualityDiversityCheckpoint, mutateQualityCandidate, archiveDefinitions, measureForagingNetwork } from '../src/discovery/quality-diversity.mjs';
import { runPerturbationStudy, compareFields } from '../src/discovery/perturbation.mjs';

const config = { id: 'qd-continuity', seed: 7809, families: ['cyclic', 'gray-scott'], candidates: 8,
  width: 16, height: 16, steps: 24, sampleEvery: 6, batchTicks: 3, bins: 4 };

test('family quality-diversity is deterministic and gives equal evaluation budgets', async () => {
  const first = await runQualityDiversity(config), second = await runQualityDiversity(config);
  assert.deepEqual(first, second);
  assert.equal(first.summary.families.cyclic.evaluated, 4);
  assert.equal(first.summary.families['gray-scott'].evaluated, 4);
  assert.equal(first.status, 'complete');
  for (const result of first.results) {
    assert.equal(result.status, 'ok');
    const world = createWorld(result.definition).step(config.steps);
    assert.equal(world.hash(), result.hash);
  }
  for (const definition of archiveDefinitions(first)) assert.equal(definition.provenance.retention.cell.split(':')[0], definition.family);
});

test('cancellation inside a candidate resumes exact RNG, sample history and parentage', async () => {
  let batches = 0;
  const paused = await runQualityDiversity(config, { shouldStop: () => batches >= 11, onProgress: () => batches++ });
  assert.equal(paused.status, 'paused');
  assert.ok(paused.pending && paused.pending.world.tick > 0);
  const resumed = await runQualityDiversity(JSON.parse(JSON.stringify(paused)));
  assert.deepEqual(resumed, await runQualityDiversity(config));
});

test('evaluation-boundary resume retains independent per-family archive history', async () => {
  const partial = await runQualityDiversity(config, { maxEvaluations: 4 });
  assert.equal(partial.nextIndex, 4); assert.equal(partial.pending, null);
  assert.deepEqual(await runQualityDiversity(partial), await runQualityDiversity(config));
});

test('paired challenge cancellation preserves both exact continuations', async () => {
  const challenged = { ...config, candidates: 2, challengeSteps: 15, objective: 'perturbation-resilience' };
  let challengeBatches = 0;
  const partial = await runQualityDiversity(challenged, {
    onProgress: progress => { if (progress.stage === 'challenge') challengeBatches++; },
    shouldStop: () => challengeBatches >= 3,
  });
  assert.equal(partial.pending.stage, 'challenge');
  assert.ok(partial.pending.control.tick > challenged.steps);
  assert.deepEqual(await runQualityDiversity(JSON.parse(JSON.stringify(partial))), await runQualityDiversity(challenged));
});

test('mutation carries explicit bounded operations and never mutates parent evidence', () => {
  const parent = createExperiment('gray-scott', { metrics: { stale: true }, observation: { stateHash: 'stale' } });
  const before = structuredClone(parent), first = mutateQualityCandidate(parent, 775, 0.4);
  assert.deepEqual(first, mutateQualityCandidate(parent, 775, 0.4));
  assert.deepEqual(parent, before); assert.equal(first.definition.metrics, undefined);
  assert.equal(first.definition.observation, undefined);
  assert.ok(first.operations.some(operation => operation.kind === 'initial-seed'));
  assert.ok(first.operations.some(operation => operation.kind === 'parameter'));
});

test('resumption rejects incompatible configuration, candidate identity and archive references', async () => {
  const state = await runQualityDiversity(config, { maxEvaluations: 2 });
  for (const change of [
    copy => copy.config.steps++,
    copy => copy.results[0].definition.seed++,
    copy => { copy.archive['wrong:0:0'] = 0; },
    copy => { copy.engineVersion = 'future'; },
  ]) {
    const modified = structuredClone(state); change(modified);
    assert.throws(() => validateQualityDiversityCheckpoint(modified));
  }
  assert.throws(() => createQualityDiversity({ families: ['cyclic', 'cyclic'] }));
  assert.throws(() => createQualityDiversity({ width: 256, candidates: 4096, steps: 20000 }));
});

test('paired perturbation measures real intervention against the intact continuation', async () => {
  const definition = createExperiment('cyclic', { width: 16, height: 16, seed: 44 });
  const baseline = createWorld(definition).step(12);
  const options = { steps: 20, sampleEvery: 5, intervention: { x: 8, y: 8, radius: 3, value: 0 } };
  const full = await runPerturbationStudy(baseline.snapshot(), options);
  assert.ok(full.samples[0].meanAbsolute > 0);
  assert.equal(full.completedSteps, 20); assert.equal(full.cancelled, false);
  assert.equal(full.controlHash, createWorld(definition).step(32).hash());
  const distance = compareFields(restoreWorld(full.control), restoreWorld(full.changed));
  assert.equal(distance.meanAbsolute, full.response.finalDistance);
  let batches = 0;
  const partial = await runPerturbationStudy(baseline.snapshot(), options, { shouldStop: () => batches >= 2, onProgress: () => batches++ });
  assert.equal(partial.cancelled, true);
  assert.deepEqual(await runPerturbationStudy(JSON.parse(JSON.stringify(partial))), full);
});

test('new world strata retain model-aware descriptors and model continuation', async () => {
  const state = await runQualityDiversity({ id: 'model-aware', seed: 2026,
    families: ['phase-ocean', 'chemical-weather', 'symbiotic-matter', 'memory-excitable'],
    width: 16, height: 16, candidates: 4, steps: 20, sampleEvery: 5 });
  assert.equal(state.summary.failed, 0);
  assert.deepEqual(Object.keys(state.results[0].descriptors), ['localCoherence', 'defects']);
  assert.ok(state.results[0].metrics.model.circularActivity >= 0);
  assert.deepEqual(Object.keys(state.results[1].descriptors), ['resourceContrast', 'coarseOrganization']);
  assert.deepEqual(Object.keys(state.results[2].descriptors), ['coexistence', 'populationMass']);
  assert.deepEqual(Object.keys(state.results[3].descriptors), ['storedHistory', 'historyContrast']);
  assert.ok(archiveDefinitions(state).length > 0);
});

test('trail-network descriptor distinguishes a real connection from separated feeding patches', () => {
  const world = createWorld(createExperiment('foraging-garden', { width: 16, height: 16, boundary: 'reflect', parameters: { agentCount: 32 } }));
  for (const field of Object.values(world.fields)) field.fill(0);
  world.fields.supply[8 * 16 + 2] = 1; world.fields.supply[8 * 16 + 13] = 1;
  for (let x = 2; x <= 13; x++) { world.fields.trail[8 * 16 + x] = 0.8; world.fields.activity[8 * 16 + x] = 1; }
  const connected = measureForagingNetwork(world);
  assert.equal(connected.sourceCount, 2); assert.equal(connected.persistentConnectivity, 1);
  assert.ok(connected.remoteTrafficFraction > 0);
  world.fields.trail[8 * 16 + 8] = 0;
  assert.equal(measureForagingNetwork(world).sourceConnectivity, 0);
  world.fields.trail.fill(0.8);
  assert.equal(measureForagingNetwork(world).trailCoverage, 1, 'a uniform field is identifiable rather than called a thin network');
});

test('network-specific foraging campaign and initialization exploration resume exactly', async () => {
  const config = { id: 'trail-replay', families: ['foraging-garden'], candidates: 3, width: 16, height: 16,
    steps: 24, sampleEvery: 6, batchTicks: 3, objective: 'resource-network', varyInitializations: true };
  const partial = await runQualityDiversity(config, { maxEvaluations: 1 });
  const full = await runQualityDiversity(config);
  assert.deepEqual(await runQualityDiversity(partial), full);
  assert.ok(full.results.every(result => result.network && Object.keys(result.descriptors).includes('sourceConnectivity')));
});

test('network measurements explicitly distinguish wrap-edge connectivity', () => {
  const world = createWorld(createExperiment('foraging-garden', { width: 16, height: 16, parameters: { agentCount: 32 } }));
  for (const field of Object.values(world.fields)) field.fill(0);
  world.fields.supply[8 * 16 + 1] = 1; world.fields.supply[8 * 16 + 14] = 1;
  for (const x of [0, 1, 14, 15]) world.fields.trail[8 * 16 + x] = 0.8;
  assert.equal(measureForagingNetwork(world, { wrapEdges: true }).persistentConnectivity, 1);
  assert.equal(measureForagingNetwork(world, { wrapEdges: false }).sourceConnectivity, 0);
  assert.throws(() => measureForagingNetwork(world, { wrapEdges: 'yes' }));
});

test('exact candidate evaluation reproduces saved metrics and challenge without parameter resampling', async () => {
  const options = { ...config, families: ['phase-ocean', 'foraging-garden'], candidates: 2, challengeSteps: 9 };
  const report = await runQualityDiversity(options);
  for (const candidate of report.results) {
    const replay = await evaluateQualityCandidate(candidate.definition, report.config);
    for (const key of ['metrics', 'response', 'hash', 'samples', 'quality', 'descriptors']) assert.deepEqual(replay[key], candidate[key]);
    assert.deepEqual(replay.definition, candidate.definition);
  }
  let batches = 0;
  const paused = await evaluateQualityCandidate(report.results[0].definition, report.config,
    { shouldStop: () => batches >= 2, onProgress: () => batches++ });
  assert.equal(paused.status, 'paused');
  const resumed = await runQualityDiversity(JSON.parse(JSON.stringify(paused.continuation)));
  assert.equal(resumed.results[0].hash, report.results[0].hash);
});

test('archive admission reconstructs all winner replacements and rejects edited evidence', async () => {
  const report = await runQualityDiversity(config);
  assert.ok(report.archiveHistory.length > 0);
  const edits = [
    copy => { delete copy.archive[Object.keys(copy.archive)[0]]; },
    copy => copy.archiveHistory.pop(),
    copy => copy.archiveHistory[0].quality++,
    copy => { copy.results[0].archiveAccepted = !copy.results[0].archiveAccepted; },
    copy => { copy.results[1].id = copy.results[0].id; copy.results[1].definition.id = copy.results[0].id; },
    copy => { const descriptors = copy.results[0].descriptors; const key = Object.keys(descriptors)[0]; descriptors.unknown = descriptors[key]; delete descriptors[key]; },
    copy => copy.results[0].samples.pop(),
  ];
  for (const edit of edits) { const copy = structuredClone(report); edit(copy); assert.throws(() => validateQualityDiversityCheckpoint(copy)); }
  const sort = value => Array.isArray(value) ? value.map(sort) : value && typeof value === 'object'
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, sort(value[key])])) : value;
  assert.doesNotThrow(() => validateQualityDiversityCheckpoint(sort(report)), 'JSON object key order has no meaning for archive admission');
});

test('persistent network selection measures a late window and resumes exact observation histories', async () => {
  const base = createExperiment('foraging-garden', { width: 16, height: 16, boundary: 'reflect', parameters: { agentCount: 32 } });
  const options = { id: 'persistent-interior', families: ['foraging-garden'], candidates: 3, width: 16, height: 16,
    steps: 32, sampleEvery: 4, batchTicks: 2, objective: 'persistent-resource-network', bases: [base] };
  const partial = await runQualityDiversity(options, { maxEvaluations: 1 }), full = await runQualityDiversity(options);
  assert.deepEqual(await runQualityDiversity(partial), full);
  for (const candidate of full.results) {
    const observed = candidate.samples.filter(sample => sample.tick >= 16);
    assert.equal(candidate.networkPersistence.observations, observed.length);
    assert.equal(candidate.descriptors.minimumConnectivity, Math.min(...observed.map(sample => sample.network.sourceConnectivity)));
    assert.equal(candidate.descriptors.maximumCoverage, Math.max(...observed.map(sample => sample.network.trailCoverage)));
    assert.equal(candidate.definition.boundary, 'reflect');
    assert.equal((await evaluateQualityCandidate(candidate.definition, full.config)).quality, candidate.quality);
  }
  assert.throws(() => createQualityDiversity({ ...options, sampleEvery: 16 }));
});

test('optional FFT numerics participates in candidate identity and survives discovery lineage', async () => {
  const numerics = { schemaVersion: 1, convolution: 'fft64-v1' };
  const base = createExperiment('lenia', { width: 16, height: 16, numerics });
  assert.deepEqual(mutateQualityCandidate(base, 144).definition.numerics, numerics);
  const config = { id: 'fft-discovery', families: ['lenia'], candidates: 2, width: 16, height: 16, steps: 8, sampleEvery: 2, bases: [base] };
  const report = await runQualityDiversity(config);
  for (const candidate of report.results) {
    assert.deepEqual(candidate.definition.numerics, numerics);
    const replay = await evaluateQualityCandidate(candidate.definition, report.config);
    assert.equal(replay.hash, candidate.hash);
    const direct = structuredClone(candidate.definition); delete direct.numerics; direct.schemaVersion = 1;
    assert.notEqual((await evaluateQualityCandidate(direct, report.config)).identity, candidate.identity);
  }
  const forged = structuredClone(report); delete forged.results[0].definition.numerics;
  assert.throws(() => validateQualityDiversityCheckpoint(forged));
  assert.throws(() => createQualityDiversity({ ...config, width: 24 }), /incompatible/);
});
