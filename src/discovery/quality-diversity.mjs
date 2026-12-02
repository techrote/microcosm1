import { ENGINE_VERSION, FAMILIES, createExperiment, validateExperiment, createWorld, restoreWorld } from '../engine/index.mjs';
import { measureWorld, featureVector, interestScore, classifyMetrics } from './metrics.mjs';
import { DEFAULT_SEARCH_RANGES } from './search.mjs';
import { compareFields, validatePerturbation, summarizeResponse, boundedRecovery } from './perturbation.mjs';
import { measureRenaissance } from '../engine/renaissance-metrics.mjs';

export const QUALITY_DIVERSITY_VERSION = 'family-map-elites-1';
const SCHEMA = 'microcosm/quality-diversity';
const clone = value => JSON.parse(JSON.stringify(value));
const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value));
const pause = () => new Promise(resolve => setTimeout(resolve, 0));
export const descriptorAxes = (family, objective) => ({
  'phase-ocean': ['localCoherence', 'defects'], 'chemical-weather': ['resourceContrast', 'coarseOrganization'],
  'symbiotic-matter': ['coexistence', 'populationMass'], 'memory-excitable': ['storedHistory', 'historyContrast'],
  'foraging-garden': objective === 'persistent-resource-network' ? ['minimumConnectivity', 'maximumCoverage']
    : objective === 'resource-network' ? ['sourceConnectivity', 'trailCoverage'] : ['feedingFraction', 'exploredSites'],
}[family] ?? ['occupancy', 'temporalChange']);
const canonical = value => Array.isArray(value) ? `[${value.map(canonical).join(',')}]`
  : value && typeof value === 'object' ? `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}` : JSON.stringify(value);

/** Reproducibility identifier only; deliberately not a cryptographic signature. */
export function discoveryIdentity(value) {
  let a = 2166136261, b = 0x9e3779b9;
  for (const code of new TextEncoder().encode(canonical(value))) {
    a = Math.imul(a ^ code, 16777619); b = Math.imul(b ^ code, 0x85ebca6b); b ^= b >>> 13;
  }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}

/** Thresholded source connectivity, explicitly a field-graph descriptor. */
export function measureForagingNetwork(world, { wrapEdges = world.definition.boundary === 'wrap' } = {}) {
  if (world.definition.family !== 'foraging-garden') throw new RangeError('A foraging-garden world is required.');
  if (typeof wrapEdges !== 'boolean') throw new TypeError('wrapEdges must be boolean.');
  const { supply, trail, barrier, activity } = world.fields, width = world.width, height = world.height, count = width * height;
  const wrap = wrapEdges;
  const neighbors = index => {
    const x = index % width, y = Math.floor(index / width), result = [];
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      let xx = x + dx, yy = y + dy;
      if (wrap) { xx = (xx + width) % width; yy = (yy + height) % height; }
      if (xx >= 0 && xx < width && yy >= 0 && yy < height) result.push(yy * width + xx);
    }
    return result;
  };
  const source = new Int16Array(count).fill(-1), queue = new Int32Array(count);
  let sourceCount = 0;
  for (let start = 0; start < count; start++) {
    if (source[start] >= 0 || supply[start] < 0.55 || barrier[start] >= 0.5) continue;
    let first = 0, last = 1; queue[0] = start; source[start] = sourceCount;
    while (first < last) for (const next of neighbors(queue[first++])) {
      if (source[next] < 0 && supply[next] >= 0.55 && barrier[next] < 0.5) { source[next] = sourceCount; queue[last++] = next; }
    }
    sourceCount++;
    if (sourceCount > 128) throw new RangeError('Network descriptor supports at most 128 separate supply patches.');
  }
  const levels = [];
  for (const threshold of [0.12, 0.25, 0.4]) {
    const seen = new Uint8Array(count), pairs = new Set();
    let active = 0, remote = 0, remoteTraffic = 0, allTraffic = 0;
    for (let index = 0; index < count; index++) {
      if (activity[index] > 0) allTraffic++;
      if (barrier[index] >= 0.5 || trail[index] < threshold) continue;
      active++;
      if (supply[index] < 0.15) { remote++; if (activity[index] > 0) remoteTraffic++; }
    }
    for (let start = 0; start < count; start++) {
      if (seen[start] || barrier[start] >= 0.5 || trail[start] < threshold) continue;
      const touched = new Set(); let first = 0, last = 1; queue[0] = start; seen[start] = 1;
      while (first < last) {
        const index = queue[first++]; if (source[index] >= 0) touched.add(source[index]);
        for (const next of neighbors(index)) if (!seen[next] && barrier[next] < 0.5 && trail[next] >= threshold) { seen[next] = 1; queue[last++] = next; }
      }
      const ids = [...touched].sort((a, b) => a - b);
      for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) pairs.add(`${ids[a]}:${ids[b]}`);
    }
    levels.push({ threshold, sourcePairCoverage: sourceCount > 1 ? pairs.size / (sourceCount * (sourceCount - 1) / 2) : 0,
      trailCoverage: active / count, remoteTrailShare: active ? remote / active : 0,
      remoteTrafficFraction: allTraffic ? remoteTraffic / allTraffic : 0 });
  }
  return { sourceCount, levels, sourceConnectivity: levels.reduce((sum, level) => sum + level.sourcePairCoverage, 0) / levels.length,
    persistentConnectivity: Math.min(...levels.map(level => level.sourcePairCoverage)),
    trailCoverage: levels[1].trailCoverage, remoteTrailShare: levels[1].remoteTrailShare, remoteTrafficFraction: levels[1].remoteTrafficFraction };
}

function integer(value, fallback, minimum, maximum, label) {
  value ??= fallback;
  if (!Number.isInteger(value) || value < minimum || value > maximum) throw new RangeError(`${label} must be an integer in [${minimum}, ${maximum}].`);
  return value;
}
function finite(value, fallback, minimum, maximum, label) {
  value ??= fallback;
  if (!Number.isFinite(value) || value < minimum || value > maximum) throw new RangeError(`${label} must be in [${minimum}, ${maximum}].`);
  return value;
}
function object(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError(`${label} must be an object.`);
}
function random(state) {
  state.rngState = (state.rngState + 0x6d2b79f5) >>> 0;
  let t = Math.imul(state.rngState ^ (state.rngState >>> 15), 1 | state.rngState);
  t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const numeric = (value, descriptor) => descriptor.integer ? Math.round(clamp(value, descriptor.min, descriptor.max)) : Number(clamp(value, descriptor.min, descriptor.max).toPrecision(10));

export function qualityRanges(family, overrides = {}) {
  const metadata = FAMILIES[family];
  if (!metadata) throw new RangeError(`Unknown family ${family}.`);
  const preferred = {
    'phase-ocean': { coupling: [0.1, 2.5], heterogeneity: [0, 0.3], phaseLag: [-0.9, 0.9], anisotropy: [-0.7, 0.7] },
    'chemical-weather': { feed: [0.02, 0.055], kill: [0.045, 0.065], feedback: [0.008, 0.045], recharge: [0.001, 0.018], uptake: [0.01, 0.12], resourceDiffusion: [0.005, 0.15], blockSize: [3, 12] },
    'symbiotic-matter': { mu: [0.12, 0.28], sigma: [0.025, 0.075], muB: [0.14, 0.3], sigmaB: [0.025, 0.075], crossCoupling: [-0.2, 0.3], competition: [0, 0.25], resourceCost: [0.05, 0.4], recharge: [0.002, 0.025] },
    'memory-excitable': { a: [0.65, 0.9], b: [0.005, 0.055], memoryRate: [0.01, 0.18], memoryDecay: [0.001, 0.03], memoryFeedback: [-0.04, 0.18] },
    'foraging-garden': { sensorDistance: [3, 12], sensorAngle: [0.3, 1.2], turnAngle: [0.2, 1.1], trailSense: [-0.5, 1.8], nutrientSense: [0.4, 3],
      mobilityDependence: [0.2, 0.9], consumption: [0.01, 0.12], foodTrail: [0.4, 2.5], decay: [0.005, 0.055], recharge: [0.004, 0.06] },
  };
  const supplied = { ...(DEFAULT_SEARCH_RANGES[family] ?? preferred[family] ?? {}), ...overrides };
  const result = {};
  for (const [key, range] of Object.entries(supplied)) {
    const descriptor = metadata.parameters[key];
    if (!descriptor) continue;
    const low = Math.max(range[0], descriptor.min), high = Math.min(range[1], descriptor.max);
    if (low <= high) result[key] = [low, high];
  }
  return result;
}

export function validateQualityDiversityConfig(input = {}) {
  object(input, 'Quality-diversity configuration');
  const families = input.families ?? ['gray-scott', 'cyclic', 'hybrid'];
  if (!Array.isArray(families) || !families.length || families.length > Object.keys(FAMILIES).length || new Set(families).size !== families.length || families.some(f => !Object.hasOwn(FAMILIES, f))) throw new RangeError('Families must be a nonempty list of unique supported families.');
  const candidates = integer(input.candidates, 96, 1, 4096, 'candidates');
  const width = integer(input.width, 48, 16, 256, 'width'), height = integer(input.height, width, 16, 256, 'height');
  const steps = integer(input.steps, 240, 1, 20000, 'steps');
  const challengeSteps = integer(input.challengeSteps, 0, 0, 20000, 'challengeSteps');
  const sampleEvery = integer(input.sampleEvery, Math.max(1, Math.floor(steps / 12)), 1, steps, 'sampleEvery');
  const work = width * height * (steps + 2 * challengeSteps) * candidates;
  if (work > 8e9) throw new RangeError('Campaign exceeds the eight-billion cell-tick budget; split it into bounded campaigns.');
  const seed = integer(input.seed, 20261202, 0, 0xffffffff, 'seed');
  const bins = integer(input.bins, 8, 2, 32, 'bins');
  const seedRounds = integer(input.seedRounds, 2, 1, 64, 'seedRounds');
  const mutationStrength = finite(input.mutationStrength, 0.16, 0, 1, 'mutationStrength');
  const resampleProbability = finite(input.resampleProbability, 0.2, 0, 1, 'resampleProbability');
  const objective = input.objective ?? 'persistent-structure';
  if (!['persistent-structure', 'dynamic-structure', 'perturbation-resilience', 'resource-network', 'persistent-resource-network'].includes(objective)) throw new RangeError('Unknown quality objective.');
  if (objective.endsWith('resource-network') && families.some(family => family !== 'foraging-garden')) throw new RangeError('Resource-network objective requires the foraging family.');
  if (objective === 'persistent-resource-network' && (steps < 4 || sampleEvery > Math.floor(steps / 4))) throw new RangeError('Persistent network selection needs at least three late-window observations.');
  if (objective === 'perturbation-resilience' && !challengeSteps) throw new RangeError('Resilience search requires a nonzero challengeSteps horizon.');
  const ranges = input.ranges ?? {};
  object(ranges, 'ranges');
  for (const [family, parameters] of Object.entries(ranges)) {
    if (!families.includes(family)) throw new RangeError('Range family is outside this campaign.');
    object(parameters, 'parameter ranges');
    for (const [key, bounds] of Object.entries(parameters)) {
      const descriptor = FAMILIES[family].parameters[key];
      if (!descriptor || !Array.isArray(bounds) || bounds.length !== 2 || bounds.some(n => !Number.isFinite(n)) || bounds[0] > bounds[1] || bounds[0] < descriptor.min || bounds[1] > descriptor.max) throw new RangeError(`Invalid ${family}.${key} range.`);
    }
  }
  const bases = input.bases ?? [];
  if (!Array.isArray(bases) || bases.length > 128) throw new RangeError('At most 128 base definitions are supported.');
  const validatedBases = bases.map(validateExperiment);
  if (validatedBases.some(base => !families.includes(base.family))) throw new RangeError('Base family is outside this campaign.');
  for (const base of validatedBases) {
    try { validateExperiment({ ...base, width, height }); }
    catch (error) { throw new RangeError(`Base ${base.id} is incompatible with the campaign grid or boundary: ${error.message}`); }
  }
  const id = input.id ?? `renaissance-${seed}`;
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) throw new RangeError('Campaign id must contain 1–80 letters, digits, underscores or dashes.');
  if (input.varyInitializations !== undefined && typeof input.varyInitializations !== 'boolean') throw new TypeError('varyInitializations must be boolean.');
  if (input.strategy !== undefined && !['map-elites', 'random'].includes(input.strategy)) throw new RangeError('Unknown quality-diversity comparison strategy.');
  return { id, seed, families: [...families], candidates, width, height, steps, challengeSteps, sampleEvery, bins, seedRounds,
    mutationStrength, resampleProbability, objective, ranges: clone(ranges), bases: validatedBases,
    batchTicks: integer(input.batchTicks, 8, 1, 64, 'batchTicks'),
    ...(input.varyInitializations ? { varyInitializations: true } : {}), ...(input.strategy ? { strategy: input.strategy } : {}) };
}

export function createQualityDiversity(input = {}) {
  const config = validateQualityDiversityConfig(input);
  return { schema: SCHEMA, version: 1, algorithmVersion: QUALITY_DIVERSITY_VERSION, engineVersion: ENGINE_VERSION,
    config, configIdentity: discoveryIdentity(config), rngState: config.seed, nextIndex: 0, pending: null,
    results: [], archive: {}, archiveHistory: [], status: 'ready' };
}

function candidateKey(definition) {
  return discoveryIdentity({ family: definition.family, width: definition.width, height: definition.height, boundary: definition.boundary,
    parameters: definition.parameters, initialization: definition.initialization, seed: definition.seed,
    ...(definition.numerics ? { numerics: definition.numerics } : {}) });
}

export function mutateQualityCandidate(input, seed, strength = 0.16, overrides = {}, options = {}) {
  const parent = validateExperiment(input), state = { rngState: integer(seed, undefined, 0, 0xffffffff, 'mutation seed') };
  finite(strength, undefined, 0, 1, 'mutation strength');
  const parameters = { ...parent.parameters }, operations = [];
  const ranges = qualityRanges(parent.family, overrides), entries = Object.entries(ranges);
  for (const [key, [low, high]] of entries) {
    if (random(state) > 0.45) continue;
    const before = parameters[key];
    const after = numeric(clamp(before + (random(state) + random(state) - 1) * (high - low) * strength, low, high), FAMILIES[parent.family].parameters[key]);
    parameters[key] = after;
    if (before !== after) operations.push({ kind: 'parameter', key, before, after });
  }
  // Mutation of the finite initial condition is explicit, never hidden in a renderer.
  const initialization = { ...parent.initialization };
  if (random(state) < 0.25) {
    const before = initialization.density;
    initialization.density = Number(clamp(before + (random(state) - 0.5) * strength, 0.01, 0.95).toPrecision(10));
    operations.push({ kind: 'density', before, after: initialization.density });
  }
  if (options.varyInitializations && random(state) < 0.12) {
    const choices = FAMILIES[parent.family].initializations;
    const before = initialization.kind, after = choices[Math.floor(random(state) * choices.length)];
    initialization.kind = after;
    operations.push({ kind: 'initialization', before, after });
  }
  operations.push({ kind: 'initial-seed', before: parent.seed, after: seed });
  const definition = createExperiment(parent.family, { ...parent, parameters, initialization, seed,
    provenance: { ...parent.provenance, parent: parent.id, mutationSeed: seed, mutationStrength: strength, operations } });
  delete definition.metrics; delete definition.observation; delete definition.provenance.retention;
  return { definition, operations };
}

function prepareCandidate(state) {
  const config = state.config, index = state.nextIndex, family = config.families[index % config.families.length];
  const candidateSeed = (random(state) * 4294967296) >>> 0;
  const parents = Object.keys(state.archive).sort().filter(key => key.startsWith(`${family}:`)).map(key => state.results[state.archive[key]]);
  const useParent = config.strategy !== 'random' && parents.length > 0 && index >= config.seedRounds * config.families.length && random(state) >= config.resampleProbability;
  let definition, operations, parentId = null;
  if (useParent) {
    const parent = parents[Math.floor(random(state) * parents.length)]; parentId = parent.id;
    ({ definition, operations } = mutateQualityCandidate(parent.definition, candidateSeed, config.mutationStrength, config.ranges[family], config));
  } else {
    const bases = config.bases.filter(base => base.family === family);
    const base = bases.length ? bases[Math.floor(index / config.families.length) % bases.length] : createExperiment(family);
    const parameters = { ...base.parameters };
    operations = [];
    for (const [key, [low, high]] of Object.entries(qualityRanges(family, config.ranges[family]))) {
      parameters[key] = numeric(low + random(state) * (high - low), FAMILIES[family].parameters[key]);
      operations.push({ kind: 'sample', key, value: parameters[key] });
    }
    if (!bases.length && (family === 'physarum' || family === 'hybrid' || FAMILIES[family].hasAgents) && !config.ranges[family]?.agentCount) parameters.agentCount = Math.max(32, Math.round(config.width * config.height * 0.18));
    const initialization = { ...base.initialization };
    if (config.varyInitializations && !bases.length) {
      const choices = FAMILIES[family].initializations;
      initialization.kind = choices[Math.floor(random(state) * choices.length)];
      operations.push({ kind: 'sample-initialization', value: initialization.kind });
    }
    definition = createExperiment(family, { ...base, parameters, initialization, seed: candidateSeed });
    if (bases.length) definition.provenance.sourceBase = base.id;
  }
  const id = `${config.id}-${String(index + 1).padStart(4, '0')}`;
  definition = validateExperiment({ ...definition, id, name: `${FAMILIES[family].name} · discovery ${index + 1}`,
    width: config.width, height: config.height, steps: config.steps,
    provenance: { ...definition.provenance, campaign: config.id, candidate: index, algorithm: QUALITY_DIVERSITY_VERSION,
      searchSeed: config.seed, parent: parentId, operations } });
  delete definition.metrics; delete definition.observation;
  const world = createWorld(definition);
  state.pending = { index, id, definition, identity: candidateKey(definition), parent: parentId, operations, stage: 'evolve',
    world: world.snapshot(), previousField: Array.from(world.field), previousTick: 0,
    samples: [{ tick: 0, activityInterval: 0, ...measureWorld(world), model: measureRenaissance(world),
      ...(config.objective === 'persistent-resource-network' ? { network: measureForagingNetwork(world) } : {}) }] };
  return world;
}

function finalizeCandidate(state, world, control, changed) {
  const pending = state.pending, config = state.config;
  const metrics = pending.samples.at(-1), model = metrics.model ?? {};
  let classification = classifyMetrics(metrics);
  const late = pending.samples.slice(Math.max(1, Math.floor(pending.samples.length / 2)));
  const persistence = late.length ? late.filter(sample => sample.variance > 1e-7 && sample.max > 0.005).length / late.length : 0;
  const temporalChange = late.reduce((sum, sample) => sum + sample.activity, 0) / Math.max(1, late.length);
  let descriptors = { occupancy: metrics.occupancy, temporalChange: clamp(Math.sqrt(Math.max(0, temporalChange)) * 2, 0, 1) };
  let quality = interestScore(metrics) * (0.35 + 0.65 * persistence);
  let network = null, networkPersistence = null;
  const family = pending.definition.family;
  if (family === 'phase-ocean') {
    // Phase histograms have an arbitrary cut at one turn; use circular measures.
    const circularActivity = late.reduce((sum, sample) => sum + (sample.model?.circularActivity ?? 0), 0) / Math.max(1, late.length);
    descriptors = { localCoherence: model.localCoherence, defects: clamp(Math.sqrt(model.defectDensity) * 8, 0, 1) };
    quality = model.localCoherence * (0.4 + 0.3 * (1 - model.globalOrder) + 0.3 * clamp(circularActivity * 5, 0, 1));
    classification = model.globalOrder > 0.95 ? 'synchronized' : model.localCoherence > 0.75 ? 'locally-coherent' : 'incoherent';
  } else if (family === 'chemical-weather') {
    descriptors = { resourceContrast: clamp(Math.sqrt(model.resourceVariance) * 4, 0, 1), coarseOrganization: clamp(Math.sqrt(model.coarseActivityVariance) * 8, 0, 1) };
  } else if (family === 'symbiotic-matter') {
    descriptors = { coexistence: model.coexistence, populationMass: clamp((model.populationA + model.populationB) * 2, 0, 1) };
    quality *= 0.25 + 0.75 * model.coexistence;
  } else if (family === 'memory-excitable') {
    descriptors = { storedHistory: model.storedHistory, historyContrast: clamp(Math.sqrt(model.historyVariance) * 4, 0, 1) };
  } else if (family === 'foraging-garden') {
    descriptors = { feedingFraction: clamp(model.meanIntake / Math.max(1e-12, world.parameters.consumption), 0, 1), exploredSites: model.activeSiteFraction };
    quality *= 0.25 + 0.75 * descriptors.feedingFraction;
    if (config.objective.endsWith('resource-network')) {
      network = measureForagingNetwork(world);
      const sparse = clamp(1 - network.trailCoverage / 0.7, 0, 1);
      quality = (0.6 * network.sourceConnectivity + 0.25 * network.remoteTrailShare + 0.15 * descriptors.feedingFraction)
        * sparse * (0.3 + 0.7 * clamp(network.remoteTrafficFraction * 4, 0, 1));
      descriptors = { sourceConnectivity: network.sourceConnectivity, trailCoverage: network.trailCoverage };
      if (!['extinct', 'uniform', 'unbounded'].includes(classification)) classification = network.sourceConnectivity > 0 ? 'source-linked-trails' : 'source-bound-feeding';
      if (config.objective === 'persistent-resource-network') {
        const observed = pending.samples.filter(sample => sample.tick >= config.steps / 2);
        networkPersistence = { windowStart: config.steps / 2, observations: observed.length,
          minimumConnectivity: Math.min(...observed.map(sample => sample.network.sourceConnectivity)),
          meanConnectivity: observed.reduce((sum, sample) => sum + sample.network.sourceConnectivity, 0) / observed.length,
          maximumCoverage: Math.max(...observed.map(sample => sample.network.trailCoverage)),
          minimumRemoteTraffic: Math.min(...observed.map(sample => sample.network.remoteTrafficFraction)),
          meanFeeding: observed.reduce((sum, sample) => sum + clamp(sample.model.meanIntake / Math.max(1e-12, world.parameters.consumption), 0, 1), 0) / observed.length };
        const p = networkPersistence;
        quality = (0.65 * p.minimumConnectivity + 0.2 * p.meanConnectivity + 0.15 * p.meanFeeding)
          * clamp(1 - p.maximumCoverage / 0.7, 0, 1) * (0.3 + 0.7 * clamp(p.minimumRemoteTraffic * 4, 0, 1));
        descriptors = { minimumConnectivity: p.minimumConnectivity, maximumCoverage: p.maximumCoverage };
        if (classification === 'source-linked-trails' && p.minimumConnectivity > 0.5 && p.minimumRemoteTraffic > 0) classification = 'persistent-source-linked-trails';
      }
    }
  }
  if (config.objective === 'dynamic-structure') quality *= 0.25 + 0.75 * clamp(Math.sqrt(Math.max(0, temporalChange)) * 2, 0, 1);
  let response = null;
  if (control && changed) {
    response = summarizeResponse(pending.initialDistance, compareFields(control, changed), measureWorld(control), measureWorld(changed));
    response.controlHash = control.hash(); response.changedHash = changed.hash(); response.steps = config.challengeSteps;
    if (config.objective === 'perturbation-resilience') quality *= 0.25 + 0.75 * boundedRecovery(response);
  }
  const bin = value => Math.min(config.bins - 1, Math.floor(clamp(value, 0, 1) * config.bins));
  const cell = `${pending.definition.family}:${Object.values(descriptors).map(bin).join(':')}`;
  const result = { index: pending.index, id: pending.id, identity: pending.identity, definition: pending.definition,
    parent: pending.parent, operations: pending.operations, status: 'ok', classification, metrics,
    features: featureVector(metrics), descriptors, persistence, quality, cell, hash: world.hash(), samples: pending.samples,
    response, ...(network ? { network } : {}), ...(networkPersistence ? { networkPersistence } : {}), disposition: ['extinct', 'uniform', 'unbounded'].includes(classification) ? 'REJECT' : 'CANDIDATE' };
  const incumbentIndex = state.archive[cell], incumbent = incumbentIndex === undefined ? null : state.results[incumbentIndex];
  const accepted = result.disposition !== 'REJECT' && quality > 0 && (!incumbent || quality > incumbent.quality);
  result.archiveAccepted = accepted;
  result.rejection = result.disposition === 'REJECT' ? classification : accepted ? null : 'occupied-cell-has-equal-or-higher-quality';
  state.results.push(result);
  if (accepted) {
    state.archive[cell] = result.index;
    state.archiveHistory.push({ evaluation: result.index + 1, cell, previous: incumbent?.id ?? null, candidate: result.id, quality, occupied: Object.keys(state.archive).length });
  }
  state.nextIndex++; state.pending = null;
  return result;
}

function summarize(state) {
  const families = {};
  for (const family of state.config.families) {
    const results = state.results.filter(result => result.definition?.family === family);
    const elites = Object.keys(state.archive).filter(key => key.startsWith(`${family}:`));
    families[family] = { evaluated: results.length, failed: results.filter(result => result.status === 'failed').length,
      occupied: elites.length, capacity: state.config.bins ** 2, coverage: elites.length / state.config.bins ** 2,
      bestQuality: Math.max(0, ...results.filter(result => result.status === 'ok').map(result => result.quality)) };
  }
  return { completed: state.nextIndex, requested: state.config.candidates, pendingTick: state.pending?.world?.tick ?? null,
    failed: state.results.filter(result => result.status === 'failed').length, rejected: state.results.filter(result => result.disposition === 'REJECT').length,
    occupied: Object.keys(state.archive).length, families };
}

/** Validate references as well as schema, so edited archives cannot silently resume. */
export function validateQualityDiversityCheckpoint(input) {
  object(input, 'Quality-diversity checkpoint');
  if (input.schema !== SCHEMA || input.version !== 1 || input.algorithmVersion !== QUALITY_DIVERSITY_VERSION || input.engineVersion !== ENGINE_VERSION) throw new RangeError('Unsupported quality-diversity continuation version.');
  const config = validateQualityDiversityConfig(input.config);
  if (input.configIdentity !== discoveryIdentity(config)) throw new RangeError('Campaign configuration identity differs; start a new campaign to change it.');
  integer(input.rngState, undefined, 0, 0xffffffff, 'rngState');
  integer(input.nextIndex, undefined, 0, config.candidates, 'nextIndex');
  if (!Array.isArray(input.results) || input.results.length !== input.nextIndex || !Array.isArray(input.archiveHistory)) throw new RangeError('Incomplete result history.');
  const reconstructedArchive = {}, reconstructedHistory = [], identities = new Set();
  for (let index = 0; index < input.results.length; index++) {
    const result = input.results[index];
    if (result.index !== index || result.definition?.family !== config.families[index % config.families.length]) throw new RangeError('Result order violates family scheduling.');
    validateExperiment(result.definition);
    if (result.identity !== candidateKey(result.definition)) throw new RangeError('Candidate identity differs from its definition.');
    if (!['ok', 'failed'].includes(result.status)) throw new RangeError('Unknown candidate status.');
    if (result.status === 'ok' && (!Number.isFinite(result.quality) || result.quality < 0 || !result.descriptors || Object.values(result.descriptors).length !== 2 || Object.values(result.descriptors).some(value => !Number.isFinite(value) || value < 0 || value > 1))) throw new RangeError('Invalid candidate measurements.');
    if (result.id !== result.definition.id || identities.has(result.id)) throw new RangeError('Candidate identifiers must be unique and match their definitions.');
    identities.add(result.id);
    if (result.status === 'failed') {
      if (result.archiveAccepted !== false) throw new RangeError('A failed candidate cannot enter the archive.');
      continue;
    }
    const bin = value => Math.min(config.bins - 1, Math.floor(value * config.bins));
    const axes = descriptorAxes(result.definition.family, config.objective);
    if (axes.some(axis => !Object.hasOwn(result.descriptors, axis))) throw new RangeError('Candidate descriptor axes differ from the family model.');
    const cell = `${result.definition.family}:${axes.map(axis => bin(result.descriptors[axis])).join(':')}`;
    if (result.cell !== cell) throw new RangeError('Descriptor values do not match the recorded archive cell.');
    const incumbent = reconstructedArchive[cell] === undefined ? null : input.results[reconstructedArchive[cell]];
    const accepted = result.disposition !== 'REJECT' && result.quality > 0 && (!incumbent || result.quality > incumbent.quality);
    if (result.archiveAccepted !== accepted) throw new RangeError('Candidate acceptance differs from its recorded comparison.');
    if (accepted) {
      reconstructedArchive[cell] = index;
      reconstructedHistory.push({ evaluation: index + 1, cell, previous: incumbent?.id ?? null, candidate: result.id,
        quality: result.quality, occupied: Object.keys(reconstructedArchive).length });
    }
    if (!Array.isArray(result.samples) || !result.samples.length || result.samples[0].tick !== 0 || result.samples.at(-1).tick !== config.steps || canonical(result.metrics) !== canonical(result.samples.at(-1))) throw new RangeError('Candidate measurement history is incomplete.');
  }
  object(input.archive, 'archive');
  for (const [cell, index] of Object.entries(input.archive)) {
    integer(index, undefined, 0, input.results.length - 1, 'archive result');
    if (input.results[index].cell !== cell || input.results[index].status !== 'ok' || input.results[index].disposition === 'REJECT') throw new RangeError('Archive references a mismatched candidate.');
  }
  if (canonical(input.archive) !== canonical(reconstructedArchive) || canonical(input.archiveHistory) !== canonical(reconstructedHistory)) throw new RangeError('Archive or archive evolution differs from the complete result history.');
  if (!['ready', 'running', 'paused', 'complete'].includes(input.status) || input.status === 'complete' && (input.nextIndex !== config.candidates || input.pending)) throw new RangeError('Inconsistent campaign completion status.');
  if (input.pending) {
    const pending = input.pending;
    if (pending.index !== input.nextIndex || pending.definition?.family !== config.families[input.nextIndex % config.families.length] || pending.identity !== candidateKey(pending.definition)) throw new RangeError('Pending candidate identity differs.');
    const world = restoreWorld(pending.world);
    if (world.tick > config.steps || discoveryIdentity(world.definition) !== discoveryIdentity(pending.definition) || !['evolve', 'challenge'].includes(pending.stage)) throw new RangeError('Invalid pending numerical state.');
    if (!Array.isArray(pending.previousField) || pending.previousField.length !== world.width * world.height || pending.previousField.some(value => !Number.isFinite(value))) throw new RangeError('Invalid pending measurement field.');
    if (!Array.isArray(pending.samples) || !pending.samples.length || pending.samples.at(-1).tick !== pending.previousTick || pending.previousTick > world.tick) throw new RangeError('Invalid pending sample history.');
    if (pending.stage === 'challenge') {
      const control = restoreWorld(pending.control), changed = restoreWorld(pending.changed);
      if (world.tick !== config.steps || control.tick !== changed.tick || control.tick < config.steps || control.tick > config.steps + config.challengeSteps) throw new RangeError('Invalid challenge continuation.');
      if (discoveryIdentity(control.definition) !== discoveryIdentity(pending.definition) || discoveryIdentity(changed.definition) !== discoveryIdentity(pending.definition)) throw new RangeError('Challenge world definitions differ from their recorded candidate.');
    }
  }
  return clone({ ...input, config });
}

/**
 * Family-stratified MAP-Elites. Families receive round-robin evaluation budgets
 * and independent archives. Quality scores are compared only within one family
 * and one descriptor cell, removing cross-family winner-takes-all selection.
 *
 * Cancellation is checked between bounded numerical batches. Both the search
 * RNG and any partial candidate (including a paired challenge) are persisted.
 */
export async function runQualityDiversity(input = {}, hooks = {}) {
  const state = input.schema === SCHEMA ? validateQualityDiversityCheckpoint(input) : createQualityDiversity(input);
  const limit = integer(hooks.maxEvaluations, state.config.candidates, 0, state.config.candidates, 'maxEvaluations');
  const checkpointEvery = integer(hooks.checkpointEvery, 1, 1, 4096, 'checkpointEvery');
  const startingIndex = state.nextIndex;
  state.status = 'running'; delete state.summary;
  let world = state.pending ? restoreWorld(state.pending.world) : null;
  let control = state.pending?.stage === 'challenge' ? restoreWorld(state.pending.control) : null;
  let changed = state.pending?.stage === 'challenge' ? restoreWorld(state.pending.changed) : null;
  const savePending = () => {
    if (!state.pending || !world) return;
    state.pending.world = world.snapshot();
    if (control && changed) { state.pending.control = control.snapshot(); state.pending.changed = changed.snapshot(); }
  };
  while (state.nextIndex < state.config.candidates && state.nextIndex - startingIndex < limit) {
    if (hooks.shouldStop?.()) break;
    let result;
    try {
      if (!state.pending) world = prepareCandidate(state);
      const pending = state.pending, config = state.config;
      if (pending.stage === 'evolve') {
        const nextSample = Math.min(config.steps, pending.previousTick + config.sampleEvery);
        world.step(Math.min(config.batchTicks, nextSample - world.tick));
        if (world.tick === nextSample) {
          const metrics = measureWorld(world, pending.previousField);
          if (!metrics.finite || !metrics.bounded) throw new Error('Candidate left its declared numerical domain.');
          pending.samples.push({ tick: world.tick, activityInterval: world.tick - pending.previousTick, ...metrics, model: measureRenaissance(world, pending.previousField),
            ...(config.objective === 'persistent-resource-network' ? { network: measureForagingNetwork(world) } : {}) });
          pending.previousTick = world.tick; pending.previousField = Array.from(world.field);
        }
        if (world.tick === config.steps) {
          if (config.challengeSteps) {
            control = restoreWorld(world.snapshot()); changed = restoreWorld(world.snapshot());
            const intervention = validatePerturbation({}, changed);
            changed.paint(intervention.x, intervention.y, intervention.radius, intervention.value, intervention.channel);
            pending.initialDistance = compareFields(control, changed); pending.intervention = intervention;
            pending.stage = 'challenge';
          } else result = finalizeCandidate(state, world, null, null);
        }
      } else {
        const batch = Math.min(config.batchTicks, config.steps + config.challengeSteps - control.tick);
        control.step(batch); changed.step(batch);
        if (control.tick === config.steps + config.challengeSteps) result = finalizeCandidate(state, world, control, changed);
      }
    } catch (error) {
      if (!state.pending) throw error;
      const pending = state.pending;
      result = { index: pending.index, id: pending.id, identity: pending.identity, definition: pending.definition,
        parent: pending.parent, operations: pending.operations, status: 'failed', disposition: 'REJECT',
        error: String(error?.message ?? error), failedStage: pending.stage, failedTick: world?.tick ?? 0,
        samples: pending.samples, archiveAccepted: false };
      state.results.push(result); state.nextIndex++; state.pending = null;
    }
    await hooks.onProgress?.({ completed: state.nextIndex, total: state.config.candidates, pendingTick: state.pending ? world.tick : null,
      stage: state.pending?.stage ?? 'complete-candidate', candidate: result ?? null, archiveCells: Object.keys(state.archive).length });
    if (result) {
      world = null; control = null; changed = null;
      if (state.nextIndex % checkpointEvery === 0 || state.nextIndex === state.config.candidates) await hooks.onCheckpoint?.(clone({ ...state, summary: summarize(state) }));
    }
    await pause();
  }
  savePending();
  state.status = state.nextIndex === state.config.candidates ? 'complete' : 'paused';
  state.summary = summarize(state);
  return state;
}

/** Evaluate one exact definition without sampling or mutating its parameters. */
export async function evaluateQualityCandidate(input, options = {}, hooks = {}) {
  const definition = validateExperiment(input), world = createWorld(definition);
  const state = createQualityDiversity({ ...options, id: 'candidate-replay', families: [definition.family],
    candidates: 1, width: definition.width, height: definition.height, steps: options.steps ?? definition.steps,
    bases: [], ranges: {} });
  state.pending = { index: 0, id: definition.id, definition, identity: candidateKey(definition),
    parent: definition.provenance?.parent ?? null, operations: definition.provenance?.operations ?? [], stage: 'evolve',
    world: world.snapshot(), previousField: Array.from(world.field), previousTick: 0,
    samples: [{ tick: 0, activityInterval: 0, ...measureWorld(world), model: measureRenaissance(world),
      ...(state.config.objective === 'persistent-resource-network' ? { network: measureForagingNetwork(world) } : {}) }] };
  const result = await runQualityDiversity(state, hooks);
  if (result.status !== 'complete') return { status: 'paused', continuation: result };
  return result.results[0];
}

export function archiveDefinitions(input) {
  const state = validateQualityDiversityCheckpoint(input);
  return Object.keys(state.archive).sort().map(cell => {
    const result = state.results[state.archive[cell]];
    return { ...clone(result.definition), metrics: clone(result.metrics),
      observation: { tick: state.config.steps, stateHash: result.hash, classification: result.classification,
        qualification: 'observed', description: 'Family-local quality-diversity elite; owner evaluation remains pending.' },
      provenance: { ...result.definition.provenance, retention: { method: QUALITY_DIVERSITY_VERSION, cell, quality: result.quality, descriptors: result.descriptors } } };
  });
}
