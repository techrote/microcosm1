import { createWorld, restoreWorld, FAMILIES } from '../engine/index.mjs';
import { measureWorld } from './metrics.mjs';

const clamp01 = value => Math.max(0, Math.min(1, value));
const pause = () => new Promise(resolve => setTimeout(resolve, 0));

function integer(value, minimum, maximum, label) {
  if (!Number.isInteger(value) || value < minimum || value > maximum) throw new RangeError(`${label} must be an integer in [${minimum}, ${maximum}].`);
  return value;
}

/** A circular field intervention. It changes state through the public editor API. */
export function validatePerturbation(input = {}, world) {
  const width = world.width, height = world.height;
  const channel = input.channel ?? FAMILIES[world.definition.family].defaultChannel;
  if (!Object.hasOwn(world.fields, channel) || (FAMILIES[world.definition.family].derivedChannels ?? ['potential']).includes(channel)) throw new RangeError('Perturbation needs a writable field channel.');
  const x = input.x ?? (width - 1) / 2, y = input.y ?? (height - 1) / 2;
  const radius = input.radius ?? Math.max(2, Math.min(width, height) / 8);
  const value = input.value ?? 0;
  if (![x, y, radius, value].every(Number.isFinite) || x < 0 || x >= width || y < 0 || y >= height || radius < 0.25 || radius > Math.min(128, Math.max(width, height)) || value < 0 || value > 1) throw new RangeError('Invalid circular perturbation.');
  return { channel, x, y, radius, value };
}

/** Paired state distance uses the canonical scalar, never pixels or a palette. */
export function compareFields(control, changed) {
  if (control.width !== changed.width || control.height !== changed.height || control.definition.family !== changed.definition.family) throw new RangeError('Comparable fields require the same family and dimensions.');
  let absolute = 0, square = 0, changedCells = 0, controlMass = 0, changedMass = 0;
  const a = control.field, b = changed.field;
  const circular = control.definition.family === 'phase-ocean';
  for (let i = 0; i < a.length; i++) {
    let difference = Math.abs(a[i] - b[i]);
    if (circular) difference = Math.min(difference, 1 - difference);
    absolute += difference; square += difference * difference;
    changedCells += difference > 1e-5 ? 1 : 0;
    controlMass += a[i]; changedMass += b[i];
  }
  return { meanAbsolute: absolute / a.length, rootMeanSquare: Math.sqrt(square / a.length),
    affectedFraction: changedCells / a.length, controlMass, changedMass,
    relativeMassDifference: Math.abs(controlMass - changedMass) / Math.max(1e-12, Math.abs(controlMass)) };
}

export function summarizeResponse(initial, final, controlMetrics, changedMetrics) {
  return {
    initialDistance: initial.meanAbsolute, finalDistance: final.meanAbsolute,
    // A contraction toward the intact continuation is measurable; it is not a
    // claim of regeneration, biological agency, or recovery of every field.
    scalarContraction: initial.meanAbsolute > 1e-12 ? 1 - final.meanAbsolute / initial.meanAbsolute : null,
    occupancyRetention: controlMetrics.occupancy > 1e-12 ? changedMetrics.occupancy / controlMetrics.occupancy : null,
    varianceRetention: controlMetrics.variance > 1e-12 ? changedMetrics.variance / controlMetrics.variance : null,
    finalAffectedFraction: final.affectedFraction,
    bounded: Boolean(controlMetrics.finite && controlMetrics.bounded && changedMetrics.finite && changedMetrics.bounded),
  };
}

/**
 * A small, public paired experiment useful to the UI and headless campaigns.
 * Returns every observed point and exact continuation checkpoints. Cancellation
 * yields a resumable pair; it never reports a partial result as a full horizon.
 */
export async function runPerturbationStudy(input, options = {}, hooks = {}) {
  let control, changed, config, samples, startTick;
  if (input?.schema === 'microcosm/perturbation-study') {
    if (input.version !== 1) throw new RangeError('Unsupported perturbation study version.');
    control = restoreWorld(input.control); changed = restoreWorld(input.changed);
    config = input.config; startTick = integer(input.startTick, 0, Number.MAX_SAFE_INTEGER, 'startTick');
    samples = structuredClone(input.samples);
    if (control.tick !== changed.tick || control.tick < startTick || control.tick > startTick + config.steps) throw new RangeError('Malformed perturbation continuation.');
  } else {
    control = input?.kind === 'checkpoint' ? restoreWorld(input) : createWorld(input);
    const warmup = integer(options.warmup ?? 0, 0, 100000, 'warmup');
    control.step(warmup);
    changed = restoreWorld(control.snapshot());
    const intervention = validatePerturbation(options.intervention, changed);
    changed.paint(intervention.x, intervention.y, intervention.radius, intervention.value, intervention.channel);
    config = { steps: integer(options.steps ?? 120, 1, 20000, 'steps'),
      sampleEvery: integer(options.sampleEvery ?? 20, 1, 20000, 'sampleEvery'), intervention };
    startTick = control.tick;
    samples = [{ tick: 0, ...compareFields(control, changed) }];
  }
  integer(config.steps, 1, 20000, 'steps'); integer(config.sampleEvery, 1, 20000, 'sampleEvery');
  let cancelled = false;
  while (control.tick < startTick + config.steps) {
    if (hooks.shouldStop?.()) { cancelled = true; break; }
    const elapsed = control.tick - startTick;
    const nextSample = (Math.floor(elapsed / config.sampleEvery) + 1) * config.sampleEvery;
    const batch = Math.min(8, startTick + Math.min(config.steps, nextSample) - control.tick);
    control.step(batch); changed.step(batch);
    if ((control.tick - startTick) % config.sampleEvery === 0 || control.tick === startTick + config.steps) samples.push({ tick: control.tick - startTick, ...compareFields(control, changed) });
    await hooks.onProgress?.({ completed: control.tick - startTick, total: config.steps });
    await pause();
  }
  const controlMetrics = measureWorld(control), changedMetrics = measureWorld(changed);
  return { schema: 'microcosm/perturbation-study', version: 1, config, startTick, samples,
    completedSteps: control.tick - startTick, cancelled,
    control: control.snapshot(), changed: changed.snapshot(),
    controlHash: control.hash(), changedHash: changed.hash(), controlMetrics, changedMetrics,
    response: summarizeResponse(samples[0], compareFields(control, changed), controlMetrics, changedMetrics),
    interpretation: 'Scalar-field contraction and retained organisation relative to an intact continuation; not proof of self-repair or agency.' };
}

export const boundedRecovery = response => response.scalarContraction === null ? 0 : clamp01(response.scalarContraction);
