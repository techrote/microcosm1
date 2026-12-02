import {ENGINE_VERSION, FAMILIES, createExperiment, validateExperiment, createWorld} from '../engine/index.mjs';
import {measureWorld, featureVector, featureDistance, interestScore, classifyMetrics, FEATURE_NAMES} from './metrics.mjs';
import {randomStream, shuffle} from './random.mjs';

const copy = value => JSON.parse(JSON.stringify(value));
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const pause = () => new Promise(resolve => setTimeout(resolve, 0));

// Search ranges are deliberately narrower than validation limits. The latter define
// legal inputs; they do not imply that every combination is a useful experiment.
export const DEFAULT_SEARCH_RANGES = {
  'gray-scott': {feed:[0.018,0.065],kill:[0.045,0.068],diffusionU:[0.65,1.25],diffusionV:[0.25,0.65],anisotropy:[-0.65,0.65],feedGradient:[-0.008,0.008]},
  barkley: {a:[0.65,0.95],b:[0.005,0.07],epsilon:[0.025,0.09],diffusion:[0.6,1.4]},
  cyclic: {states:[5,16],threshold:[1,3],radius:[1,2]},
  lenia: {mu:[0.12,0.33],sigma:[0.018,0.075],radius:[3,8],dt:[0.06,0.15]},
  physarum: {sensorAngle:[0.3,1.3],turnAngle:[0.15,1.4],sensorDistance:[3,15],speed:[0.5,1.8],deposit:[0.04,0.2],decay:[0.01,0.08],trailDiffusion:[0.3,0.9]},
  hybrid: {feed:[0.02,0.06],kill:[0.045,0.065],sensorDistance:[3,12],sensorAngle:[0.35,1.1],chemicalDeposit:[0.003,0.04],chemistrySense:[-1.5,2.5],trailFeed:[-0.015,0.02]},
  life: {},
};

function boundedInteger(value, fallback, min, max, name) {
  const n = value === undefined ? fallback : value;
  if (!Number.isInteger(n) || n < min || n > max) throw new RangeError(`${name} must be an integer in [${min}, ${max}].`);
  return n;
}

export function validateCampaign(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('Campaign must be an object.');
  const families = input.families ?? ['gray-scott', 'cyclic', 'physarum', 'hybrid'];
  if (!Array.isArray(families) || !families.length || families.length > Object.keys(FAMILIES).length || families.some(f => !Object.hasOwn(FAMILIES, f))) throw new RangeError('Campaign has an unknown or empty simulation family list.');
  const strategy = input.strategy ?? 'novelty';
  if (!['random', 'latin', 'novelty', 'grid'].includes(strategy)) throw new RangeError('Unknown search strategy.');
  const seed = boundedInteger(input.seed, 101, 0, 0xffffffff, 'seed');
  const candidates = boundedInteger(input.candidates, 24, 1, 512, 'candidates');
  const width = boundedInteger(input.width, 64, 16, 256, 'width'), height = boundedInteger(input.height, width, 16, 256, 'height');
  const steps = boundedInteger(input.steps, 600, 1, 20000, 'steps');
  if (width * height * steps * candidates > 4e9) throw new RangeError('Campaign exceeds the four-billion cell-tick work budget. Split the campaign into smaller runs.');
  const retain = boundedInteger(input.retain, Math.min(8,candidates), 1, candidates, 'retain');
  const sampleEvery = boundedInteger(input.sampleEvery, Math.max(1,Math.floor(steps/12)), 1, steps, 'sampleEvery');
  const mutationStrength = input.mutationStrength ?? 0.12;
  if (!Number.isFinite(mutationStrength) || mutationStrength < 0 || mutationStrength > 1) throw new RangeError('mutationStrength must be in [0,1].');
  const noveltyThreshold = input.noveltyThreshold ?? 0.025;
  if (!Number.isFinite(noveltyThreshold) || noveltyThreshold < 0 || noveltyThreshold > 1) throw new RangeError('noveltyThreshold must be in [0,1].');
  const id = typeof input.id === 'string' && /^[a-zA-Z0-9_-]{1,96}$/.test(input.id) ? input.id : `campaign-${seed}`;
  const bases = input.bases === undefined ? [] : input.bases;
  if (!Array.isArray(bases) || bases.length > 128) throw new RangeError('bases must contain at most 128 experiment definitions.');
  const normalizedBases = bases.map(validateExperiment);
  const ranges = input.ranges === undefined ? {} : input.ranges;
  if (!ranges || typeof ranges !== 'object' || Array.isArray(ranges)) throw new TypeError('ranges must map families to parameter bounds.');
  for (const [family, parameters] of Object.entries(ranges)) {
    if (!Object.hasOwn(FAMILIES,family) || !parameters || typeof parameters !== 'object' || Array.isArray(parameters)) throw new RangeError('Invalid range family.');
    for (const [name, bounds] of Object.entries(parameters)) {
      const descriptor=Object.hasOwn(FAMILIES[family].parameters,name)?FAMILIES[family].parameters[name]:null;
      if (!descriptor || !Array.isArray(bounds) || bounds.length!==2 || bounds.some(v=>!Number.isFinite(v)) || bounds[0]>bounds[1] || bounds[0]<descriptor.min || bounds[1]>descriptor.max) throw new RangeError(`Invalid range for ${family}.${name}.`);
    }
  }
  let grid = undefined;
  if (strategy==='grid') {
    if (families.length!==1 || !input.grid || typeof input.grid!=='object' || Array.isArray(input.grid)) throw new TypeError('Grid search requires exactly one family and a grid parameter object.');
    grid={}; let count=1;
    for(const [key,values] of Object.entries(input.grid)) {
      const descriptor=Object.hasOwn(FAMILIES[families[0]].parameters,key)?FAMILIES[families[0]].parameters[key]:null;
      if(!descriptor||!Array.isArray(values)||!values.length||values.length>64||values.some(v=>!Number.isFinite(v)||v<descriptor.min||v>descriptor.max))throw new RangeError(`Invalid grid values for ${key}.`);
      grid[key]=[...values];count*=values.length;
    }
    if(!Object.keys(grid).length || count>512)throw new RangeError('Grid must contain 1–512 combinations.');
    if(candidates!==count)throw new RangeError(`Grid has ${count} combinations; set candidates=${count}.`);
  }
  return {id, seed, families:[...new Set(families)], candidates, steps, width, height, strategy, retain, sampleEvery,
    mutationStrength, noveltyThreshold, ranges:copy(ranges), bases:normalizedBases, ...(grid?{grid}:{})};
}

function rangesFor(family, overrides={}) {
  const descriptors=FAMILIES[family].parameters, defaults=DEFAULT_SEARCH_RANGES[family]??{}, result={};
  for(const [key,range] of Object.entries({...defaults,...overrides})) {
    const descriptor=descriptors[key]; if(!descriptor || typeof descriptor.default!=='number')continue;
    result[key]=[Math.max(descriptor.min,range[0]),Math.min(descriptor.max,range[1])];
    if(result[key][0]>result[key][1])delete result[key];
  }
  if(!Object.keys(result).length && family!=='life') {
    for(const [key,descriptor] of Object.entries(descriptors)) {
      if(typeof descriptor.default!=='number'||/dt|count|population|birth|surviv|state|radius/i.test(key))continue;
      const span=(descriptor.max-descriptor.min)*0.15;
      result[key]=[Math.max(descriptor.min,descriptor.default-span),Math.min(descriptor.max,descriptor.default+span)];
    }
  }
  return result;
}

function parameterValue(value, descriptor) {
  const bounded=clamp(value,descriptor.min,descriptor.max);
  return descriptor.step>=1 || descriptor.integer ? Math.round(bounded) : Number(bounded.toPrecision(9));
}

export function mutateExperiment(input, seed, strength=0.1) {
  if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw new RangeError('Mutation seed must be uint32.');
  if(!Number.isFinite(strength)||strength<0||strength>1)throw new RangeError('Mutation strength must be in [0,1].');
  const definition=validateExperiment(input), random=randomStream(seed), descriptor=FAMILIES[definition.family];
  const ranges=rangesFor(definition.family), parameters={...definition.parameters};
  for(const [key,[min,max]] of Object.entries(ranges)) {
    if(random()>0.65)continue;
    const original=parameters[key]??descriptor.parameters[key].default;
    parameters[key]=parameterValue(original+(random()+random()+random()-1.5)*(max-min)*strength,descriptor.parameters[key]);
  }
  const result=createExperiment(definition.family,{...definition,id:`${(definition.id??definition.family).slice(0,110)}-m${seed.toString(36)}`,name:`${definition.name.slice(0,170)} · mutation`,seed,parameters,
    initialization:{...definition.initialization,density:clamp((definition.initialization.density??0.2)+(random()-0.5)*strength,0.01,0.95)},
    provenance:{...definition.provenance,parent:definition.id,mutation:{seed,strength}}});
  delete result.metrics; delete result.observation; delete result.provenance.retention;
  return result;
}

function scalarSignature(field) {
  let hash=2166136261>>>0;
  for(let i=0;i<field.length;i++){ const value=Math.round(clamp(field[i],0,1)*4095);hash=Math.imul(hash^(value&255),16777619)>>>0;hash=Math.imul(hash^(value>>>8),16777619)>>>0; }
  return hash.toString(16).padStart(8,'0');
}

function novelty(features, reference) {
  if(!reference.length)return 1;
  const distances=reference.map(r=>featureDistance(features,r.features)).sort((a,b)=>a-b).slice(0,5);
  return distances.reduce((a,b)=>a+b,0)/distances.length;
}

export function selectDiverse(results, retain, threshold=0.025) {
  const candidates=results.filter(r=>r.status==='ok'&&r.score>0.015&&!['extinct','uniform','unbounded'].includes(r.classification));
  const selected=[], used=new Set(), signatures=new Set();
  // One strongest specimen per family first; subsequent choices maximize quality and
  // nearest-neighbor distance. A field fingerprint ignores rendering colors.
  const families=[...new Set(candidates.map(r=>r.definition.family))];
  for(const family of families) {
    const best=candidates.filter(r=>r.definition.family===family).sort((a,b)=>b.score-a.score||a.index-b.index)[0];
    if(best&&selected.length<retain){selected.push(best);used.add(best.index);signatures.add(`${family}:${best.signature}`);}
  }
  while(selected.length<retain) {
    let best=null,bestValue=-Infinity;
    for(const candidate of candidates) {
      if(used.has(candidate.index)||signatures.has(`${candidate.definition.family}:${candidate.signature}`))continue;
      const within=selected.filter(s=>s.definition.family===candidate.definition.family);
      const distance=within.length?Math.min(...within.map(s=>featureDistance(candidate.features,s.features))):1;
      if(distance<threshold)continue;
      const value=candidate.score*0.35+distance*0.65;
      if(value>bestValue){bestValue=value;best=candidate;}
    }
    if(!best)break;
    selected.push(best);used.add(best.index);signatures.add(`${best.definition.family}:${best.signature}`);
  }
  return selected;
}

export async function runCampaign(input={},hooks={}) {
  const config=validateCampaign(input), random=randomStream(config.seed), results=[], archive=new Map();
  const permutations={};
  for(let familyIndex=0;familyIndex<config.families.length;familyIndex++) {
    const family=config.families[familyIndex], count=Math.ceil((config.candidates-familyIndex)/config.families.length);
    for(const key of Object.keys(rangesFor(family,config.ranges[family])))permutations[`${family}:${key}`]=shuffle(Array.from({length:Math.max(0,count)},(_,i)=>i),random);
  }
  let cancelled=false;
  for(let index=0;index<config.candidates;index++) {
    if(hooks.shouldStop?.()){cancelled=true;break;}
    const family=config.families[index%config.families.length], candidateSeed=config.strategy==='grid'?config.seed:(random()*4294967296)>>>0;
    let definition;
    try {
      const bases=config.bases.filter(b=>b.family===family), base=bases.length?bases[index%bases.length]:createExperiment(family);
      const parents=[...archive.values()].filter(r=>r.definition.family===family);
      const useParent=config.strategy==='novelty'&&parents.length&&index>=config.families.length*2&&random()<0.7;
      if(useParent) {
        definition=mutateExperiment(parents[Math.floor(random()*parents.length)].definition,candidateSeed,config.mutationStrength);
        for(const [key,[min,max]] of Object.entries(config.ranges[family]??{}))definition.parameters[key]=parameterValue(clamp(definition.parameters[key],min,max),FAMILIES[family].parameters[key]);
      }
      else {
        const parameters={...base.parameters};
        if(config.strategy==='grid') {
          let coordinate=index;
          for(const [key,values] of Object.entries(config.grid)){parameters[key]=values[coordinate%values.length];coordinate=Math.floor(coordinate/values.length);}
        } else for(const [key,[min,max]] of Object.entries(rangesFor(family,config.ranges[family]))) {
          const strata=permutations[`${family}:${key}`], withinFamilyIndex=Math.floor(index/config.families.length);
          const fraction=config.strategy==='latin'?(strata[withinFamilyIndex]+random())/strata.length:random();
          parameters[key]=parameterValue(min+(max-min)*fraction,FAMILIES[family].parameters[key]);
        }
        if(config.strategy!=='grid' && !bases.length && (family==='physarum'||family==='hybrid') && !config.ranges[family]?.agentCount)parameters.agentCount=Math.max(32,Math.round(config.width*config.height*(0.1+random()*0.18)));
        const initializations=FAMILIES[family].initializations??[base.initialization.kind];
        const initialization={...base.initialization};
        // Preserve controlled initialization when an explicit base is supplied.
        if(config.strategy!=='grid'&&!bases.length&&initializations.length>1&&random()<0.35)initialization.kind=initializations[Math.floor(random()*initializations.length)];
        definition=createExperiment(family,{...base,parameters,initialization,seed:candidateSeed});
      }
      delete definition.metrics; delete definition.observation; delete definition.provenance.retention;
      definition=validateExperiment({...definition,id:`${config.id}-${String(index+1).padStart(3,'0')}`,name:`${FAMILIES[family].name} · ${index+1}`,
        width:config.width,height:config.height,steps:config.steps,provenance:{...definition.provenance,...(!useParent&&bases.length?{sourceBase:base.id}:{}),generation:useParent?'mutation':'sampled',campaign:config.id,candidate:index,searchSeed:config.seed,strategy:config.strategy,engineVersion:ENGINE_VERSION}});
      const world=createWorld(definition), samples=[];
      let previous=world.field.slice(), previousTick=0, metrics;
      samples.push({tick:0,activityInterval:0,...measureWorld(world)});
      while(world.tick<config.steps) {
        if(hooks.shouldStop?.()){cancelled=true;break;}
        const target=Math.min(config.steps,previousTick+config.sampleEvery);
        while(world.tick<target) {
          if(hooks.shouldStop?.()){cancelled=true;break;}
          world.step(Math.min(32,target-world.tick));await pause();
        }
        if(cancelled)break;
        metrics=measureWorld(world,previous);samples.push({tick:world.tick,activityInterval:world.tick-previousTick,...metrics});
        if(!metrics.finite||!metrics.bounded)throw new Error('Candidate produced nonfinite or out-of-domain scalar state.');
        previous=world.field.slice();previousTick=world.tick;
      }
      if(cancelled)break;
      const features=featureVector(metrics), score=interestScore(metrics), sameFamily=results.filter(r=>r.status==='ok'&&r.definition.family===family);
      const result={index,status:'ok',definition,metrics,features,score,novelty:novelty(features,sameFamily),classification:classifyMetrics(metrics),hash:world.hash(),signature:scalarSignature(world.field),samples,retained:false};
      const key=`${family}:${Math.min(3,Math.floor(metrics.occupancy*4))}:${Math.min(3,Math.floor(metrics.entropy*4))}:${Math.min(3,Math.floor(Math.sqrt(metrics.activity)*8))}`;
      result.archiveCell=key;
      if(score>0.015&&(!archive.has(key)||archive.get(key).score<score))archive.set(key,result);
      results.push(result);
    } catch(error) {
      results.push({index,status:'failed',definition:definition??null,error:String(error?.message??error),retained:false});
    }
    const preview=selectDiverse(results,config.retain,config.noveltyThreshold);
    await hooks.onProgress?.({completed:index+1,total:config.candidates,candidate:results.at(-1),best:preview.map(r=>({definition:r.definition,metrics:r.metrics,score:r.score,classification:r.classification}))});
    await pause();
  }
  const selected=selectDiverse(results,config.retain,config.noveltyThreshold), selectedIds=new Set(selected.map(r=>r.index));
  for(const result of results)result.retained=selectedIds.has(result.index);
  const retained=selected.map(result=>({...copy(result.definition),metrics:copy(result.metrics),observation:{tick:config.steps,classification:result.classification,stateHash:result.hash,
    activityInterval:result.samples.at(-1).activityInterval,qualification:'observed',description:`Measured ${result.classification} state at tick ${config.steps}; heuristic classification, not a biological claim.`},
    provenance:{...result.definition.provenance,retention:{method:'family-balanced-farthest-descriptor',noveltyThreshold:config.noveltyThreshold,score:result.score,novelty:result.novelty}}}));
  const classes={};for(const result of results)if(result.status==='ok')classes[result.classification]=(classes[result.classification]??0)+1;
  return {schemaVersion:1,engineVersion:ENGINE_VERSION,algorithmVersion:'discovery-1',config,featureNames:[...FEATURE_NAMES],results,retained,
    summary:{completed:results.length,requested:config.candidates,failed:results.filter(r=>r.status==='failed').length,retained:retained.length,cancelled,archiveCells:archive.size,classifications:classes}};
}
