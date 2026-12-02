/** Model-aware measurements. They describe finite trajectories, not life/chaos. */
const TAU = 2 * Math.PI;
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
function variance(a, average = mean(a)) { let total = 0; for (const value of a) total += (value - average) ** 2; return total / a.length; }
function covariance(a, b) { const ma = mean(a), mb = mean(b); let total = 0; for (let i = 0; i < a.length; i++) total += (a[i] - ma) * (b[i] - mb); return total / a.length; }
const phaseDifference = value => value - Math.floor(value + .5);

export function measurePhaseOcean(world, previousPhase) {
  if (world.definition.family !== 'phase-ocean') throw new RangeError('Phase measurements require a phase-ocean world');
  const { phase, coherence, frequency } = world.fields, n = phase.length, w = world.width, h = world.height;
  if (previousPhase && previousPhase.length !== n) throw new RangeError('Previous phase dimensions differ');
  let sine = 0, cosine = 0, advance = 0, defects = 0, positiveDefects = 0, negativeDefects = 0, plaquettes = 0;
  for (let i = 0; i < n; i++) { sine += Math.sin(TAU * phase[i]); cosine += Math.cos(TAU * phase[i]); if (previousPhase) advance += Math.abs(phaseDifference(phase[i] - previousPhase[i])); }
  const wrap = world.definition.boundary === 'wrap';
  for (let y = 0; y < (wrap ? h : h - 1); y++) for (let x = 0; x < (wrap ? w : w - 1); x++) {
    const right = (x + 1) % w, down = (y + 1) % h, a = phase[y * w + x], b = phase[y * w + right], c = phase[down * w + right], d = phase[down * w + x];
    const winding = Math.round(phaseDifference(b - a) + phaseDifference(c - b) + phaseDifference(d - c) + phaseDifference(a - d));
    if (winding !== 0) { defects += Math.abs(winding); if (winding > 0) positiveDefects += winding; else negativeDefects -= winding; } plaquettes++;
  }
  const p = world.parameters, frequencyScale = 2 * Math.max(1e-12, p.omega + p.heterogeneity + p.coupling);
  return { globalOrder: Math.hypot(sine, cosine) / n, localCoherence: mean(coherence), phaseDefects: defects, positiveDefects, negativeDefects,
    defectDensity: plaquettes ? defects / plaquettes : 0, meanAngularFrequency: (mean(frequency) - .5) * frequencyScale,
    angularFrequencyVariance: variance(frequency) * frequencyScale ** 2, circularActivity: previousPhase ? advance / n : 0 };
}

export function measureRenaissance(world, previousField) {
  const f = world.fields, family = world.definition.family;
  if (family === 'foraging-garden') {
    const occupied = f.activity.reduce((s, x) => s + (x > 0 ? 1 : 0), 0);
    return { meanResource: mean(f.resource), resourceVariance: variance(f.resource), trailResourceCovariance: covariance(f.trail, f.resource),
      activeSiteFraction: occupied / f.activity.length, barrierFraction: f.barrier.reduce((s, x) => s + (x >= .5 ? 1 : 0), 0) / f.barrier.length,
      meanIntake: f.intake.reduce((s, x) => s + x, 0) / world.agents.x.length };
  }
  if (family === 'phase-ocean') return measurePhaseOcean(world, previousField);
  if (family === 'chemical-weather') return { meanResource: mean(f.resource), resourceVariance: variance(f.resource), coarseActivityVariance: variance(f.organization),
    activityResourceCovariance: covariance(f.v, f.resource), coarseBlocks: world._weather.count.length, resourceScale: world.parameters.blockSize };
  if (family === 'symbiotic-matter') {
    const populationA = mean(f.a), populationB = mean(f.b); let overlap = 0;
    for (let i = 0; i < f.a.length; i++) overlap += Math.min(f.a[i], f.b[i]);
    return { populationA, populationB, coexistence: populationA + populationB ? 2 * Math.min(populationA, populationB) / (populationA + populationB) : 0,
      overlap: overlap / f.a.length, meanResource: mean(f.resource), resourceVariance: variance(f.resource) };
  }
  if (family === 'memory-excitable') return { storedHistory: mean(f.memory), historyVariance: variance(f.memory), excitationHistoryCovariance: covariance(f.u, f.memory),
    meanExcitation: mean(f.u), meanRecovery: mean(f.v) };
  return {};
}
