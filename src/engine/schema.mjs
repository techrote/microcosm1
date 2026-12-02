import { ENGINE_VERSION, FAMILIES } from './metadata.mjs';
export const LIMITS=Object.freeze({minSize:16,maxSize:512,maxSteps:1000000,maxMetadataBytes:1000000});
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
export function finite(value,name,min,max,integer=false) {
  if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max||(integer&&!Number.isInteger(value))) throw new RangeError(`${name} must be ${integer?'an integer':'a finite number'} in [${min}, ${max}]`);
  return value;
}
export function validateParameters(family,input={}) {
  if(!plain(input)) throw new TypeError('parameters must be an object');
  const spec=FAMILIES[family]?.parameters;
  if(!spec) throw new RangeError(`Unknown simulation family: ${family}`);
  for(const key of Object.keys(input)) if(!Object.hasOwn(spec,key)) throw new RangeError(`Unknown ${family} parameter: ${key}`);
  return Object.fromEntries(Object.entries(spec).map(([key,d])=>[key,finite(Object.hasOwn(input,key)?input[key]:d.default,`parameters.${key}`,d.min,d.max,d.integer)]));
}
function jsonClone(value) {
  let str; try { str=JSON.stringify(value,(_key,item)=>{if(typeof item==='number'&&!Number.isFinite(item)) throw 0; if(typeof item==='function'||typeof item==='bigint') throw 0; return item;}); }
  catch {throw new TypeError('Experiment must contain finite, JSON-serializable values');}
  if(str.length>LIMITS.maxMetadataBytes) throw new RangeError('Experiment metadata exceeds 1 MB');
  return JSON.parse(str);
}
function textValue(value,key,fallback,max=4000) {
  if(value===undefined) return fallback;
  if(typeof value!=='string'||value.length>max) throw new TypeError(`${key} must be a string of at most ${max} characters`);
  return value;
}
export function validateNumerics(input,family,width,height,boundary) {
  if(input===undefined)return undefined;
  if(!plain(input))throw new TypeError('numerics must be an object');
  if(Object.keys(input).some(key=>!['schemaVersion','convolution'].includes(key)))throw new RangeError('Unknown numerical implementation option');
  if(input.schemaVersion!==1||input.convolution!=='fft64-v1')throw new RangeError('Unsupported numerical implementation; expected fft64-v1 schemaVersion 1');
  if(!['lenia','symbiotic-matter'].includes(family))throw new RangeError('FFT convolution is supported only for continuous cellular matter');
  if(boundary!=='wrap')throw new RangeError('FFT convolution requires wrapped boundaries');
  if((width&(width-1))!==0||(height&(height-1))!==0)throw new RangeError('FFT convolution requires power-of-two width and height');
  return {schemaVersion:1,convolution:'fft64-v1'};
}
export function validateExperiment(input) {
  if(!plain(input)) throw new TypeError('Experiment must be an object');
  if(input.schemaVersion!==1&&input.schemaVersion!==2) throw new RangeError(`Unsupported experiment schemaVersion: ${input.schemaVersion}`);
  if(input.engineVersion!==ENGINE_VERSION) throw new RangeError(`Unsupported engineVersion: ${input.engineVersion}; expected ${ENGINE_VERSION}`);
  const family=input.family;
  if(typeof family!=='string'||!Object.hasOwn(FAMILIES,family)) throw new RangeError(`Unknown simulation family: ${String(family)}`);
  const info=FAMILIES[family];
  const width=finite(input.width,'width',16,512,true),height=finite(input.height,'height',16,512,true),seed=finite(input.seed,'seed',0,0xffffffff,true);
  const boundary=input.boundary??'wrap';
  if(boundary!=='wrap'&&boundary!=='reflect') throw new RangeError('boundary must be wrap or reflect');
  const numerics=validateNumerics(input.numerics,family,width,height,boundary);
  if(input.schemaVersion===2&&!numerics)throw new RangeError('Experiment schemaVersion 2 requires an explicit numerical implementation');
  const parameters=validateParameters(family,input.parameters);
  const initial=input.initialization??{};
  if(!plain(initial)) throw new TypeError('initialization must be an object');
  const kind=initial.kind??info.defaultInitialization;
  if(!info.initializations.includes(kind)) throw new RangeError(`Unsupported ${family} initialization: ${kind}`);
  const density=finite(initial.density??.28,'initialization.density',0,1);
  const rendering=input.render??{};
  if(!plain(rendering)) throw new TypeError('render must be an object');
  const channel=rendering.channel??info.defaultChannel;
  if(!info.channels.includes(channel)) throw new RangeError(`Unknown ${family} rendering channel: ${channel}`);
  const mode=rendering.mode??'scalar';
  if(!['scalar','gradient','contour','composite'].includes(mode)) throw new RangeError(`Unsupported rendering mode: ${mode}`);
  if(rendering.channels!==undefined&&(!Array.isArray(rendering.channels)||rendering.channels.length<1||rendering.channels.length>3||rendering.channels.some(c=>!info.channels.includes(c))))throw new RangeError('Composite channels must name one to three family fields');
  const palette=rendering.palette??(family==='cyclic'?'phase':family==='gray-scott'?'lagoon':'ember');
  if(!['ember','lagoon','mineral','mono','phase'].includes(palette)) throw new RangeError(`Unsupported palette: ${palette}`);
  const gain=finite(rendering.gain??(family==='gray-scott'||family==='hybrid'?2.4:1),'render.gain',.1,20);
  const steps=finite(input.steps??info.defaultSteps,'steps',0,LIMITS.maxSteps,true);
  const provenance=input.provenance??{};
  if(!plain(provenance)) throw new TypeError('provenance must be an object');
  if(input.tags!==undefined&&(!Array.isArray(input.tags)||input.tags.length>40||input.tags.some(t=>typeof t!=='string'||t.length>100))) throw new TypeError('tags must be an array of short strings');
  return jsonClone({...input,schemaVersion:numerics?2:1,engineVersion:ENGINE_VERSION,id:textValue(input.id,'id',`${family}-${seed}`,128),name:textValue(input.name,'name',info.name,200),description:textValue(input.description,'description',info.description),family,seed,width,height,boundary,...(numerics?{numerics}:{}),parameters,initialization:{...initial,kind,density},render:{...rendering,palette,channel,mode,gain},steps,provenance});
}
export function createExperiment(family='gray-scott',overrides={}) {
  if(!plain(overrides)) throw new TypeError('Experiment overrides must be an object');
  if(!Object.hasOwn(FAMILIES,family)) throw new RangeError(`Unknown simulation family: ${family}`);
  return validateExperiment({schemaVersion:1,engineVersion:ENGINE_VERSION,family,seed:1,width:192,height:192,boundary:'wrap',...overrides,family});
}
export function parseLifeRule(rule) {
  if(typeof rule!=='string'||!/^B[0-8]*\/S[0-8]*$/i.test(rule)) throw new RangeError('Life rule must have the form B3/S23');
  const [birth,survival]=rule.toUpperCase().split('/'),mask=part=>[...part.slice(1)].reduce((bits,digit)=>bits|(1<<Number(digit)),0);
  return {birthMask:mask(birth),survivalMask:mask(survival)};
}
export function formatLifeRule(parameters) {
  const digits=mask=>Array.from({length:9},(_,n)=>mask&(1<<n)?n:'').join('');
  return `B${digits(parameters.birthMask)}/S${digits(parameters.survivalMask)}`;
}
