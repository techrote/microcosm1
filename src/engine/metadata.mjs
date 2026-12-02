import { RENAISSANCE_FAMILIES } from './renaissance.mjs';
export const ENGINE_VERSION = '0.1.0';
const p = (label, min, max, step, value, extra = {}) => ({ label, min, max, step, default: value, ...extra });
const chemistry = {
  feed: p('Feed rate', .005, .09, .0005, .035), kill: p('Removal rate', .025, .085, .0005, .062),
  diffusionU: p('Substrate diffusion', .05, 1.5, .05, 1), diffusionV: p('Activator diffusion', .02, 1, .02, .5),
  dt: p('Time step', .1, 1.5, .1, 1), anisotropy: p('Diffusion anisotropy', -.9, .9, .05, 0),
  feedGradient: p('Spatial feed gradient', -.025, .025, .001, 0),
};
const agents = {
  agentCount: p('Agent population', 32, 32768, 1, 5000, { integer: true }),
  sensorDistance: p('Sensor distance', 1, 28, .5, 9), sensorAngle: p('Sensor angle (radians)', .1, 2.5, .05, .65),
  turnAngle: p('Turn angle (radians)', .02, 2.5, .05, .4), speed: p('Speed (cells per tick)', .1, 3, .1, 1.2),
  deposit: p('Trail deposition', .005, .6, .005, .12), decay: p('Trail evaporation', .001, .15, .001, .035),
  trailDiffusion: p('Trail diffusion', 0, 1, .02, .7), wander: p('Angular noise', 0, .5, .01, .015),
};
export const FAMILIES = {
  ...RENAISSANCE_FAMILIES,
  'gray-scott': { name: 'Gray–Scott', description: 'Autocatalytic chemistry: substrate feeds activator, which diffuses and decays.',
    parameters: chemistry, channels: ['u', 'v'], defaultChannel: 'v', initializations: ['spots','center','ring','noise','stripes'], defaultInitialization: 'spots', defaultSteps: 1400 },
  barkley: { name: 'Excitable medium', description: 'Barkley activation and recovery fields support pulses and spiral waves.',
    parameters: { a: p('Excitability', .45, .95, .01, .75), b: p('Excitation threshold', .005, .1, .001, .02),
      epsilon: p('Fast time scale', .01, .12, .005, .04), diffusion: p('Activator diffusion', .2, 2, .05, 1),
      dx: p('Spatial step', .35, 1, .05, .5), dt: p('Time step', .01, .1, .005, .04) },
    channels: ['u','v'], defaultChannel: 'u', initializations: ['spiral','wave','spots','ring','noise'], defaultInitialization: 'spiral', defaultSteps: 400 },
  cyclic: { name: 'Cyclic automaton', description: 'Discrete phases invade their predecessors through a local threshold rule.',
    parameters: { states: p('Number of states', 3, 24, 1, 12, {integer:true}), threshold: p('Invasion threshold',1,8,1,1,{integer:true}), radius:p('Neighbourhood radius',1,2,1,1,{integer:true}) },
    channels:['phase'], defaultChannel:'phase', initializations:['noise','sectors','spiral','stripes'], defaultInitialization:'noise', defaultSteps:260 },
  life: { name:'Outer-totalistic life', description:'Binary cellular matter with editable birth and survival bitmasks.',
    parameters:{ birthMask:p('Birth neighbour mask',0,511,1,8,{integer:true}), survivalMask:p('Survival neighbour mask',0,511,1,12,{integer:true}) },
    channels:['cells'], defaultChannel:'cells', initializations:['noise','gliders','oscillator','acorn','r-pentomino'], defaultInitialization:'noise', defaultSteps:180 },
  lenia: { name:'Continuous cellular matter', description:'A normalized radial convolution and smooth growth law evolve continuous cell mass.',
    parameters:{ radius:p('Kernel radius',3,12,1,5,{integer:true}), mu:p('Growth centre',.05,.45,.005,.2), sigma:p('Growth width',.01,.15,.005,.04), dt:p('Time step',.02,.3,.01,.1), kernelPeak:p('Ring radius / support',.2,.8,.05,.5), kernelWidth:p('Ring width / support',.08,.3,.01,.15) },
    channels:['mass','potential'], defaultChannel:'mass', initializations:['droplets','center','ring','noise','lattice'], defaultInitialization:'noise', defaultSteps:220 },
  physarum: { name:'Trail collective', description:'Mobile sensing agents reinforce a diffusing, evaporating trail field.',
    parameters:agents, channels:['trail'], defaultChannel:'trail', initializations:['noise','ring','center','spokes'], defaultInitialization:'noise', defaultSteps:450 },
  hybrid: { name:'Chemical gardeners', description:'Two-way coupling: agents sense activator, leave chemical seeds, and alter their future environment.',
    parameters:{...chemistry,...agents,agentCount:p('Agent population',32,32768,1,3500,{integer:true}), chemistrySense:p('Chemical attraction',-3,3,.1,1.2), chemicalDeposit:p('Activator deposition',0,.12,.002,.018), trailFeed:p('Trail / feed coupling',-.04,.04,.001,.008)},
    channels:['u','v','trail'], defaultChannel:'v', initializations:['spots','noise','ring','center'], defaultInitialization:'spots', defaultSteps:900 },
};
function freeze(value) { for(const item of Object.values(value)) if(item && typeof item==='object' && !Object.isFrozen(item)) freeze(item); return Object.freeze(value); }
freeze(FAMILIES);
