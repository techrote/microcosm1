/**
 * Additive Renaissance model registry. Historical GENESIS kernels and their
 * versioned fingerprints are deliberately left untouched. Every field listed
 * here is checkpointed; caches in the model modules are reconstructible.
 */
import { preparePhaseOcean, initializePhaseOcean, phaseOceanStep, phaseOceanDerived } from './phase-ocean.mjs';
import { prepareChemicalWeather, initializeChemicalWeather, chemicalWeatherStep, chemicalWeatherDerived } from './chemical-weather.mjs';
import { prepareSymbioticMatter, initializeSymbioticMatter, symbioticMatterStep, symbioticMatterDerived } from './symbiotic-matter.mjs';
import { initializeMemoryExcitable, memoryExcitableStep } from './memory-excitable.mjs';
import { initializeForagingGarden, initializeForagers, foragingGardenStep } from './foraging-garden.mjs';

const p = (label, min, max, step, value, extra = {}) => ({ label, min, max, step, default: value, ...extra });
const excitable = {
  a: p('Excitability', .45, .95, .01, .75), b: p('Excitation threshold', .005, .1, .001, .02),
  epsilon: p('Fast time scale', .01, .12, .005, .04), diffusion: p('Activator diffusion', .2, 2, .05, 1),
  dx: p('Spatial step', .35, 1, .05, .5), dt: p('Time step', .01, .1, .005, .04),
};

export const RENAISSANCE_MODEL_REVISION = '1';
export const RENAISSANCE_FAMILIES = {
  'foraging-garden': {
    name: 'Foraging garden',
    description: 'Obstacle-aware agents consume a diffusing nutrient field and reinforce trails in proportion to feeding. Nutrient supply, starvation, trail feedback and environmental barriers jointly shape the collective.',
    parameters: {
      agentCount: p('Agent population', 32, 32768, 1, 2600, { integer: true }),
      sensorDistance: p('Sensor distance', 1, 28, .5, 7), sensorAngle: p('Sensor angle', .1, 2.5, .05, .65),
      turnAngle: p('Turn angle', .02, 2.5, .05, .45), speed: p('Speed (cells per tick)', .1, 3, .1, 1), wander: p('Angular noise', 0, .5, .01, .04),
      trailSense: p('Trail attraction', -3, 3, .1, .8), nutrientSense: p('Nutrient attraction', 0, 5, .1, 1.8),
      mobilityDependence: p('Nutrient-dependent mobility', 0, 1, .05, .5),
      consumption: p('Nutrient consumption per arrival', 0, 1, .005, .035), foodTrail: p('Feeding / trail reinforcement', 0, 5, .05, 1.2),
      deposit: p('Resource-independent trail baseline', 0, .3, .005, .008), decay: p('Trail fading', .001, .15, .001, .018),
      trailDiffusion: p('Trail diffusion', 0, 1, .02, .6), resourceDiffusion: p('Nutrient diffusion', 0, 1, .02, .18),
      recharge: p('Supply replenishment rate', 0, .2, .002, .018), resourceInitial: p('Initial free nutrient', 0, 1, .05, .25),
    },
    channels: ['trail', 'resource', 'supply', 'barrier', 'activity', 'intake'], derivedChannels: ['activity', 'intake'], hasAgents: true,
    defaultChannel: 'trail', initializations: ['springs', 'labyrinth', 'islands', 'noise'], defaultInitialization: 'springs', defaultSteps: 900,
  },
  'phase-ocean': {
    name: 'Phase ocean',
    description: 'Locally coupled phase oscillators with intrinsic frequency variation, phase lag and directional coupling. Inspect coherence and instantaneous frequency as well as phase.',
    parameters: {
      coupling: p('Local coupling', 0, 5, .05, 1.6), omega: p('Mean angular frequency', 0, 3, .025, .35),
      heterogeneity: p('Frequency variation', 0, 2, .01, .12), phaseLag: p('Coupling phase lag', -3.14, 3.14, .02, .15),
      anisotropy: p('Horizontal / vertical coupling', -.95, .95, .05, 0), dt: p('Time step', .005, .5, .005, .12),
    },
    channels: ['phase', 'intrinsic', 'coherence', 'frequency'], derivedChannels: ['coherence', 'frequency'],
    defaultChannel: 'phase', initializations: ['noise', 'vortex', 'dipole', 'front', 'synchronized'],
    defaultInitialization: 'dipole', defaultSteps: 500,
  },
  'chemical-weather': {
    name: 'Chemical weather',
    description: 'Fast autocatalytic chemistry consumes a slow coarse resource landscape; that landscape feeds back into local reaction rates. Coarse cells retain finite resource and exchange it locally.',
    parameters: {
      feed: p('Base feed', .005, .09, .0005, .033), kill: p('Removal rate', .025, .085, .0005, .059),
      diffusionU: p('Substrate diffusion', .05, 1.5, .05, 1), diffusionV: p('Activator diffusion', .02, 1, .02, .5),
      dt: p('Time step', .1, 1.5, .1, 1), anisotropy: p('Diffusion anisotropy', -.9, .9, .05, 0),
      feedGradient: p('Spatial feed gradient', -.025, .025, .001, 0),
      blockSize: p('Coarse resource scale (cells)', 2, 32, 1, 8, { integer: true }),
      resourceDiffusion: p('Coarse resource exchange', 0, .5, .005, .025), recharge: p('Resource replenishment', 0, .05, .0005, .004),
      uptake: p('Activity / resource uptake', 0, .25, .002, .035), feedback: p('Resource / feed feedback', -.06, .06, .001, .026),
      resourceInitial: p('Initial resource', 0, 1, .05, .8), resourceContrast: p('Initial resource contrast', 0, .8, .025, .2),
    },
    channels: ['u', 'v', 'resource', 'organization'], derivedChannels: ['organization'], channelMax: { u: 4, v: 4 },
    defaultChannel: 'v', initializations: ['spots', 'center', 'ring', 'noise', 'stripes'], defaultInitialization: 'spots', defaultSteps: 1800,
  },
  'symbiotic-matter': {
    name: 'Symbiotic continuous matter',
    description: 'Two continuous cellular populations interact through distinct normalized nonlocal kernels and compete for a diffusing resource. Positive growth consumes resource; decay returns none.',
    parameters: {
      radius: p('Primary kernel radius', 3, 12, 1, 5, { integer: true }), radiusRatio: p('Second / first kernel radius', .5, 2, .1, 1.2),
      mu: p('Primary growth centre', .05, .45, .005, .2), sigma: p('Primary growth width', .01, .15, .005, .04),
      muB: p('Second growth centre', .05, .45, .005, .22), sigmaB: p('Second growth width', .01, .15, .005, .045),
      crossCoupling: p('Reciprocal nonlocal influence', -.6, .6, .02, .12), competition: p('Overlap inhibition', 0, 1, .02, .08),
      resourceCost: p('Resource cost per mass created', 0, 2, .025, .15), recharge: p('Resource replenishment', 0, .1, .001, .008),
      resourceDiffusion: p('Resource diffusion', 0, .5, .01, .1), resourceInitial: p('Initial resource', 0, 1, .05, .8),
      dt: p('Time step', .01, .25, .01, .1),
    },
    channels: ['a', 'b', 'resource', 'potential', 'potentialB'], derivedChannels: ['potential', 'potentialB'],
    defaultChannel: 'a', initializations: ['noise', 'droplets', 'lattice', 'territories', 'ring'], defaultInitialization: 'territories', defaultSteps: 350,
  },
  'memory-excitable': {
    name: 'Excitable memory field',
    description: 'Excitation writes a slow diffusing memory field. Accumulated memory shifts the local excitation threshold, so later waves encounter a landscape modified by earlier ones.',
    parameters: {
      ...excitable, memoryRate: p('Excitation writes memory', 0, 1, .005, .12), memoryDecay: p('Memory fading', 0, .5, .002, .006),
      memoryFeedback: p('Memory / threshold feedback', -.15, .4, .005, .07), memoryDiffusion: p('Memory diffusion', 0, 1, .01, .035),
    },
    channels: ['u', 'v', 'memory'], defaultChannel: 'u', initializations: ['spiral', 'wave', 'spots', 'ring', 'noise', 'scar', 'archipelago'],
    defaultInitialization: 'spiral', defaultSteps: 700,
  },
};

export function prepareRenaissance(world) {
  switch (world.definition.family) {
    case 'phase-ocean': preparePhaseOcean(world); break;
    case 'chemical-weather': prepareChemicalWeather(world); break;
    case 'symbiotic-matter': prepareSymbioticMatter(world); break;
  }
}
export function initializeRenaissance(world) {
  switch (world.definition.family) {
    case 'phase-ocean': initializePhaseOcean(world); return true;
    case 'chemical-weather': initializeChemicalWeather(world); return true;
    case 'symbiotic-matter': initializeSymbioticMatter(world); return true;
    case 'memory-excitable': initializeMemoryExcitable(world); return true;
    case 'foraging-garden': initializeForagingGarden(world); return true;
    default: return false;
  }
}
export function renaissanceStep(world) {
  switch (world.definition.family) {
    case 'phase-ocean': phaseOceanStep(world); return true;
    case 'chemical-weather': chemicalWeatherStep(world); return true;
    case 'symbiotic-matter': symbioticMatterStep(world); return true;
    case 'memory-excitable': memoryExcitableStep(world); return true;
    case 'foraging-garden': foragingGardenStep(world); return true;
    default: return false;
  }
}
export function refreshRenaissance(world, parameter) {
  const family = world.definition.family;
  if (family === 'phase-ocean') phaseOceanDerived(world);
  else if (family === 'chemical-weather') {
    if (parameter === 'blockSize') prepareChemicalWeather(world);
    chemicalWeatherDerived(world);
  } else if (family === 'symbiotic-matter') {
    if (parameter === 'radius' || parameter === 'radiusRatio') prepareSymbioticMatter(world);
    symbioticMatterDerived(world);
  }
}
export function initializeRenaissanceAgents(world, start = 0) {
  if (world.definition.family !== 'foraging-garden') return false;
  initializeForagers(world, start); return true;
}
