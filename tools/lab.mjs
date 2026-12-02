#!/usr/bin/env node
import { readAtlas } from './atlas-source.mjs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cpus, totalmem, platform, arch } from 'node:os';
import { performance } from 'node:perf_hooks';
import { ENGINE_VERSION, FAMILIES, createExperiment, validateExperiment, createWorld, restoreWorld } from '../src/engine/index.mjs';
import { measureWorld, runCampaign } from '../src/discovery/index.mjs';
import { colorize } from '../src/render/color.mjs';
import { encodePNG } from './png.mjs';
import { validateHeadlessCampaign } from './campaign-budget.mjs';
const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const argv = process.argv.slice(2), command = argv.shift() || 'help';
const opts = {}, positional = [];
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) { const key = argv[i].slice(2); opts[key] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true; }
  else positional.push(argv[i]);
}
function number(key, fallback, min, max) { const value = opts[key] === undefined ? fallback : Number(opts[key]); if (!Number.isFinite(value) || !Number.isInteger(value) || value < min || value > max) throw new Error(`--${key} must be an integer ${min}..${max}`); return value; }
async function json(path) { const text = await readFile(path,'utf8'); if (text.length > 64 * 1024 * 1024) throw new Error('File exceeds 64 MiB limit'); return JSON.parse(text); }
async function atlas() { const result=await readAtlas(root); if(!Array.isArray(result))throw new Error('Invalid Atlas index'); return result; }
async function load(which) {
  if (!which) throw new Error('Specify an Atlas id, family, or JSON file');
  if (Object.hasOwn(FAMILIES, which)) return createExperiment(which);
  if (which.endsWith('.json') || which.includes('/') || which.includes('\\')) return json(resolve(which));
  const found = (await atlas()).find(x => x.id === which); if (found) return validateExperiment(found);
  return json(resolve(which));
}
async function directory(path) { await mkdir(path,{recursive:true}); return path; }
async function save(path, data) { await writeFile(path, JSON.stringify(data, null, 2) + '\n'); }
function environment() { return {timestamp:new Date().toISOString(),engineVersion:ENGINE_VERSION,node:process.version,platform:platform(),architecture:arch(),cpu:cpus()[0]?.model,visibleLogicalCPUs:cpus().length,totalMemoryBytes:totalmem(),scope:'Cloud CPU, single Node process. Not owner hardware or browser frame rate.'}; }
function csv(rows) { if(!rows.length)return '';const keys=Object.keys(rows[0]).filter(k => ['number','boolean','string'].includes(typeof rows[0][k]));return keys.join(',')+'\n'+rows.map(r=>keys.map(k=>JSON.stringify(r[k]??'')).join(',')).join('\n')+'\n'; }
function specimenWorld(definition) {
  if (definition.kind === 'checkpoint') return restoreWorld(definition);
  const def = structuredClone(definition);
  if (opts.size !== undefined) def.width=def.height=number('size',96,16,512);
  if (opts.seed !== undefined) def.seed=number('seed',1,0,0xffffffff);
  if (opts.boundary !== undefined) def.boundary=opts.boundary;
  return createWorld(def);
}
async function run(which, renderOnly=false) {
  const input=await load(which), world=specimenWorld(input);
  const steps=number('steps', input.kind==='checkpoint'?100:input.steps??500,0,1000000);
  const interval=number('sample',Math.max(1,Math.floor(Math.max(1,steps)/64)),1,1000000);
  const rows=[], before=performance.now(); let previous=world.field.slice();
  rows.push({tick:world.tick,activityInterval:0,...measureWorld(world)});
  for(let done=0;done<steps;){const n=Math.min(interval,steps-done);world.step(n);done+=n;rows.push({tick:world.tick,activityInterval:n,...measureWorld(world,previous)});previous=world.field.slice();}
  const elapsedMs=performance.now()-before;
  const out=await directory(resolve(opts.out||`output/${input.id||input.definition?.id||input.family||'experiment'}`));
  const render={...world.definition.render}; if(opts.palette)render.palette=opts.palette;if(opts.channel)render.channel=opts.channel;if(opts.mode)render.mode=opts.mode;if(opts.gain)render.gain=Number(opts.gain);
  const rgba=colorize(world,render);
  await writeFile(join(out,'specimen.png'),encodePNG(world.width,world.height,rgba,number('scale',3,1,8)));
  const report={environment:environment(),definition:world.definition,tick:world.tick,hash:world.hash(),steps,elapsedMs,stepsPerSecond:steps/(elapsedMs/1000),metrics:rows.at(-1),samples:rows};
  await save(join(out,'result.json'),report);await writeFile(join(out,'metrics.csv'),csv(rows));
  if(!renderOnly){await save(join(out,'experiment.json'),world.definition);await save(join(out,'checkpoint.json'),world.snapshot());}
  console.log(JSON.stringify({out,tick:world.tick,hash:report.hash,elapsedMs,metrics:report.metrics},null,2));
}
async function validate(which) {
  const list=which==='atlas'?(await atlas()):[await load(which)], ids=new Set();
  for(const input of list){ if(input.kind==='checkpoint')restoreWorld(input);else{const d=validateExperiment(input);if(ids.has(d.id))throw new Error('Duplicate specimen id: '+d.id);ids.add(d.id);} }
  console.log(`Validated ${list.length} ${which==='atlas'?'Atlas definitions':'document(s)'}.`);
}
async function benchmark() {
  const sizes=String(opts.sizes||opts.size||'64,128,256').split(',').map(Number);
  if(!sizes.length||sizes.length>8||sizes.some(s=>!Number.isInteger(s)||s<16||s>512))throw new Error('--sizes requires up to 8 sizes in 16..512');
  const families=String(opts.families||Object.keys(FAMILIES).join(',')).split(',');
  const counts=opts.counts?String(opts.counts).split(',').map(Number):[null];
  if(counts.length>8||counts.some(n=>n!==null&&(!Number.isInteger(n)||n<32||n>32768)))throw new Error('--counts requires up to 8 populations in 32..32768');
  const steps=number('steps',60,1,10000), repeat=number('repeat',3,1,10), results=[];
  if(families.length*sizes.length*counts.length*repeat>256)throw new Error('Benchmark exceeds 256 runs; split the request');
  for(const family of families)for(const size of sizes)for(const count of counts){
    const times=[],cpuTimes=[];let hash;let agentCount=0;
    for(let repetition=0;repetition<repeat;repetition++){
      if(count!==null&&!FAMILIES[family]?.parameters.agentCount)throw new Error('--counts only applies to agent families');
      const world=createWorld(createExperiment(family,{seed:429,width:size,height:size,parameters:count===null?{}:{agentCount:count}}));world.step(50);const start=performance.now(),cpuStart=process.cpuUsage();world.step(steps);times.push(performance.now()-start);const used=process.cpuUsage(cpuStart);cpuTimes.push((used.user+used.system)/1000);hash=world.hash();agentCount=world.agents?.x?.length||0;
    }
    times.sort((a,b)=>a-b);cpuTimes.sort((a,b)=>a-b);const medianMs=times[Math.floor(times.length/2)],medianCpuMs=cpuTimes[Math.floor(cpuTimes.length/2)];const row={family,width:size,height:size,agentCount,steps,repeat,warmupTicks:50,medianMs,medianCpuMs,stepsPerSecond:steps*1000/medianMs,stepsPerCpuSecond:steps*1000/medianCpuMs,cellUpdatesPerSecond:steps*1000*size*size/medianMs,hash,samplesMs:times,cpuSamplesMs:cpuTimes};results.push(row);console.error(`${family.padEnd(12)} ${size}² ${agentCount?agentCount+' agents ':''} ${row.stepsPerSecond.toFixed(1)} wall steps/s; ${row.stepsPerCpuSecond.toFixed(1)} CPU steps/s`);
  }
  const out=resolve(opts.out||'output/benchmark.json');await directory(resolve(out,'..'));await save(out,{environment:environment(),results});console.log(out);
}
async function search() {
  let config=positional[0] ? await json(resolve(positional[0])) : {};
  config={...config,id:config.id||'owner-discovery',seed:number('seed',config.seed??731,0,0xffffffff),families:opts.families?String(opts.families).split(','):config.families||['gray-scott','cyclic','physarum','hybrid'],candidates:number('candidates',config.candidates??24,1,4096),steps:number('steps',config.steps??400,1,100000),width:number('size',config.width??64,16,256),height:number('size',config.height??64,16,256),strategy:opts.strategy||config.strategy||'novelty',retain:number('retain',config.retain??8,1,256)};
  config=validateHeadlessCampaign(config);
  const report=await runCampaign(config,{onProgress:p=>console.error(`${p.completed}/${p.total} candidates`)});
  const out=await directory(resolve(opts.out||`output/${config.id}`));await save(join(out,'campaign.json'),report);
  const retained=report.retained||[];await save(join(out,'retained.json'),retained);
  console.log(JSON.stringify({out,summary:report.summary,retained:retained.length},null,2));
}
async function sweep() {
  const which=positional[0],parameter=positional[1];if(!parameter)throw new Error('sweep requires specimen/family and parameter');
  const base=await load(which);if(!FAMILIES[base.family]?.parameters[parameter])throw new Error('Unknown sweep parameter');
  const descriptor=FAMILIES[base.family].parameters[parameter];
  const low=Number(opts.min??descriptor.min),high=Number(opts.max??descriptor.max),count=number('count',8,2,128),steps=number('steps',base.steps??500,1,100000);
  if(!Number.isFinite(low)||!Number.isFinite(high)||low<descriptor.min||high>descriptor.max||low>high)throw new Error('Sweep endpoints must lie inside parameter range');
  const out=await directory(resolve(opts.out||'output/sweep')),results=[];
  for(let i=0;i<count;i++){
    const value=low+(high-low)*i/(count-1),def=structuredClone(base);def.parameters[parameter]=descriptor.integer||descriptor.step===1?Math.round(value):value;
    try{const world=specimenWorld(def);world.step(steps);const metrics=measureWorld(world);const file=`${String(i).padStart(3,'0')}.png`;await writeFile(join(out,file),encodePNG(world.width,world.height,colorize(world,def.render),2));results.push({index:i,value:def.parameters[parameter],definition:world.definition,tick:world.tick,hash:world.hash(),metrics,image:file});}
    catch(error){results.push({index:i,value,error:error.message});}
  }
  await save(join(out,'sweep.json'),{environment:environment(),parameter,low,high,count,steps,results});console.log(out);
}
async function compare() {
  if(positional.length<2)throw new Error('compare requires two specimen ids or paths');const results=[];
  for(const which of positional.slice(0,2)){const input=await load(which),w=specimenWorld(input),steps=number('steps',input.steps??500,0,1000000),lag=Math.min(20,steps);w.step(steps-lag);const previous=w.field.slice();w.step(lag);results.push({name:input.name||which,family:w.definition.family,tick:w.tick,activityInterval:lag,hash:w.hash(),metrics:measureWorld(w,previous)});}
  const delta={};for(const key of Object.keys(results[0].metrics))if(typeof results[0].metrics[key]==='number'&&typeof results[1].metrics[key]==='number')delta[key]=results[1].metrics[key]-results[0].metrics[key];
  const report={specimens:results,delta,note:'Metric differences are heuristic descriptors, not evidence of biological or aesthetic superiority.'};if(opts.out)await save(resolve(opts.out),report);console.log(JSON.stringify(report,null,2));
}
const help=`MICROCOSM headless laboratory · engine ${ENGINE_VERSION}

npm run lab -- atlas                         List curated specimens
npm run lab -- families                      List models and parameters
npm run lab -- validate atlas|file.json       Validate versioned data
npm run lab -- run ID|FAMILY|FILE [--steps N]  Execute, PNG + CSV + checkpoint
npm run lab -- render ID [--out DIR]          Render reproducible specimen
npm run lab -- analyse ID [--sample N]        Measure evolution and export
npm run lab -- compare ID_A ID_B              Compare numerical descriptors
npm run lab -- search [CONFIG]               Bounded automated discovery
npm run lab -- sweep ID PARAM --min X --max Y --count 8
npm run lab -- benchmark [--sizes 64,128,256]  Measure actual cloud CPU

Common run options: --seed UINT32 --size 16..512 --steps N --sample N
  --palette lagoon|ember|mineral|mono|phase --channel NAME
  --mode scalar|gradient|contour --gain N --scale 1..8 --out DIR
Search: --families gray-scott,hybrid --candidates 24 --steps 400
  --strategy random|latin|novelty --size 64 --seed 731 --retain 8
Benchmark: --families gray-scott,physarum --steps 60 --repeat 3 --out FILE
  --counts 250,1000,5000 (agent families only)

Definitions restart from seed. Checkpoint input continues saved state;
--steps specifies additional ticks. Node 22+; no dependencies required.`;
try {
  if(command==='help'||command==='--help'||command==='-h')console.log(help);
  else if(command==='atlas'||command==='list'){for(const d of await atlas())console.log(`${d.id.padEnd(30)} ${d.family.padEnd(12)} ${d.name} · tick ${d.steps}`);}
  else if(command==='families')console.log(JSON.stringify(FAMILIES,null,2));
  else if(command==='run'||command==='analyse')await run(positional[0]);
  else if(command==='render')await run(positional[0],true);
  else if(command==='validate')await validate(positional[0]||'atlas');
  else if(command==='benchmark')await benchmark();
  else if(command==='search')await search();
  else if(command==='sweep')await sweep();
  else if(command==='compare')await compare();
  else throw new Error(`Unknown command: ${command}. Run help.`);
} catch(error) { console.error('MICROCOSM: '+error.message);process.exitCode=1; }
