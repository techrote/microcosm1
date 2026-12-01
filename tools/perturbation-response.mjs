#!/usr/bin/env node
/** Matched-control intervention protocol. All definitions are embedded for replay. */
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {resolve,dirname,join,basename} from 'node:path';
import {createHash} from 'node:crypto';
import os from 'node:os';
import {ENGINE_VERSION,createExperiment,createWorld,restoreWorld,FAMILIES} from '../src/engine/index.mjs';
import {measureWorld} from '../src/discovery/index.mjs';
import {colorize} from '../src/render/color.mjs';
import {encodePNG} from './png.mjs';

const args=process.argv.slice(2),option=(name,fallback)=>{const at=args.indexOf(name);return at<0?fallback:args[at+1];};
if(args.includes('--help')) {console.log('node tools/perturbation-response.mjs [--out evidence/perturbation-response.json] [--replay existing-report.json] [--no-images]\nRuns matched unperturbed / central-erasure controls, records regional recovery and global divergence, and verifies stored hashes in replay mode.');process.exit(0);}
const out=resolve(option('--out','evidence/perturbation-response.json')),replayPath=option('--replay',null),images=!args.includes('--no-images');
const reference=replayPath?JSON.parse(await readFile(resolve(replayPath),'utf8')):null;
const atlas=reference?[]:JSON.parse(await readFile(new URL('../atlas/index.json',import.meta.url),'utf8'));
const frameDirectory=join(dirname(out),basename(out,'.json')+'-frames');await mkdir(dirname(out),{recursive:true});if(images)await mkdir(frameDirectory,{recursive:true});
const sourceHash=createHash('sha256');for(const file of (await readdir(new URL('../src/engine/',import.meta.url))).filter(x=>x.endsWith('.mjs')).sort()){sourceHash.update(file+'\0');sourceHash.update(await readFile(new URL('../src/engine/'+file,import.meta.url)));}
const offsets=[0,25,100,250,500,1000,1500],threshold=.1;
const byId=id=>{const definition=atlas.find(d=>d.id===id);if(!definition)throw new Error(`Required Atlas specimen ${id} is missing`);return definition;};
const chosen=reference?reference.experiments.map(e=>e.definition):['lacuna-reef','ivory-labyrinth','expanding-diadem','radial-memory'].map(byId);
if(!reference)chosen.push(atlas.find(d=>d.family==='hybrid')??createExperiment('hybrid',{id:'chemical-garden-control',name:'Chemical garden control',seed:20261201,width:96,height:96,steps:900,parameters:{agentCount:2500},provenance:{kind:'specified-control',note:'Default hybrid parameters with fixed seed and population; not a search discovery.'}}));
if(!reference){const base=byId('expanding-diadem');chosen.push({...base,id:'expanding-diadem-rim',name:base.name+' / rim intervention',provenance:{...base.provenance,kind:'specified-perturbation-followup',parentSpecimen:base.id,note:'Same initial state as the central null intervention; target a nonempty rim site selected before perturbation.'}});}

function regionMask(w,cx,cy,radius){const indices=[],wrap=w.definition.boundary==='wrap';for(let y=0;y<w.height;y++)for(let x=0;x<w.width;x++){let dx=Math.abs(x-cx),dy=Math.abs(y-cy);if(wrap){dx=Math.min(dx,w.width-dx);dy=Math.min(dy,w.height-dy);}if(dx*dx+dy*dy<=radius*radius)indices.push(y*w.width+x);}return indices;}
function regional(field,indices){let sum=0,occupied=0;for(const i of indices){sum+=field[i];occupied+=field[i]>threshold?1:0;}return{mean:sum/indices.length,occupancy:occupied/indices.length,mass:sum};}
function difference(a,b,indices=null){let total=0,maximum=0;if(indices){for(const i of indices){const v=Math.abs(a[i]-b[i]);total+=v;maximum=Math.max(maximum,v);}return{meanAbsolute:total/indices.length,maximum};}for(let i=0;i<a.length;i++){const v=Math.abs(a[i]-b[i]);total+=v;maximum=Math.max(maximum,v);}return{meanAbsolute:total/a.length,maximum};}
async function imagePair(control,disturbed,definition,suffix){if(!images)return null;const gap=4,w=control.width,h=control.height,width=w*2+gap,pixels=new Uint8ClampedArray(width*h*4),a=colorize(control,definition.render),b=colorize(disturbed,definition.render);for(let y=0;y<h;y++){pixels.set(a.subarray(y*w*4,(y+1)*w*4),y*width*4);pixels.set(b.subarray(y*w*4,(y+1)*w*4),(y*width+w+gap)*4);for(let x=w;x<w+gap;x++){const i=(y*width+x)*4;pixels[i]=12;pixels[i+1]=18;pixels[i+2]=22;pixels[i+3]=255;}}const file=definition.id+'-'+suffix+'.png';await writeFile(join(frameDirectory,file),encodePNG(width,h,pixels,2));return basename(frameDirectory)+'/'+file;}

async function study(definition,expected){
 const world=createWorld(definition),intervention=expected?.intervention??{tick:definition.steps,channel:FAMILIES[definition.family].defaultChannel,x:Math.floor(definition.width/2),y:Math.floor(definition.height/2),radius:Math.max(3,Math.round(Math.min(definition.width,definition.height)*.08)),value:0};
 world.step(intervention.tick);if(!expected&&definition.id==='expanding-diadem-rim'){let peak=0;for(let i=1;i<world.field.length;i++)if(world.field[i]>world.field[peak])peak=i;intervention.x=peak%world.width;intervention.y=Math.floor(peak/world.width);intervention.radius=3;intervention.regionSelection='Maximum mass cell at intervention tick; ties use first row-major index';}const initialHash=world.hash(),checkpoint=world.snapshot(),control=restoreWorld(checkpoint),disturbed=restoreWorld(checkpoint),mask=regionMask(world,intervention.x,intervention.y,intervention.radius),before=regional(world.fields[intervention.channel],mask);
 const brushCells=disturbed.paint(intervention.x,intervention.y,intervention.radius,intervention.value,intervention.channel);if(brushCells!==mask.length)throw new Error('Measured region does not match the boundary-aware brush footprint');
 const affectedChannels=Object.keys(world.fields).filter(c=>difference(control.fields[c],disturbed.fields[c]).meanAbsolute>0);
 const removedMean=before.mean-regional(disturbed.fields[intervention.channel],mask).mean,rows=[],frames=[];let elapsed=0,previousControl=null,previousDisturbed=null;
 for(const after of expected?.sampleOffsets??offsets){
  const activityInterval=after-elapsed;control.step(activityInterval);disturbed.step(activityInterval);elapsed=after;
  const localControl=regional(control.fields[intervention.channel],mask),localDisturbed=regional(disturbed.fields[intervention.channel],mask),globalDifference=difference(control.fields[intervention.channel],disturbed.fields[intervention.channel]),regionalDifference=difference(control.fields[intervention.channel],disturbed.fields[intervention.channel],mask);
  const row={after,activityInterval,tick:control.tick,controlHash:control.hash(),disturbedHash:disturbed.hash(),controlLocal:localControl,disturbedLocal:localDisturbed,localMeanFractionOfPreErase:before.mean>1e-12?localDisturbed.mean/before.mean:null,localMeanFractionOfEvolvingControl:localControl.mean>1e-12?localDisturbed.mean/localControl.mean:null,globalDifference,regionalDifference,controlMetrics:measureWorld(control,previousControl),disturbedMetrics:measureWorld(disturbed,previousDisturbed)};
  rows.push(row);previousControl=control.field.slice();previousDisturbed=disturbed.field.slice();if([0,500,1500].includes(after)){const file=await imagePair(control,disturbed,definition,'after-'+after);if(file)frames.push({after,file,layout:'unperturbed control left; erased branch right'});}
 }
 const replayCheck=expected?{initialHash:initialHash===expected.initialHash,samples:rows.map((row,i)=>({after:row.after,control:row.controlHash===expected.samples[i]?.controlHash,disturbed:row.disturbedHash===expected.samples[i]?.disturbedHash}))}:null;
 console.log(`${definition.id}: erased regional mean ${removedMean.toFixed(6)}, final occupancy ${rows.at(-1).disturbedLocal.occupancy.toFixed(3)} / control ${rows.at(-1).controlLocal.occupancy.toFixed(3)}, global difference ${rows.at(-1).globalDifference.meanAbsolute.toFixed(6)}`);
 return{definition,intervention:{...intervention,affectedChannels},regionCells:mask.length,brushCells,occupancyThreshold:threshold,sampleOffsets:rows.map(r=>r.after),initialHash,preErase:before,removedRegionalMean:removedMean,interventionChangedState:affectedChannels.length>0,interventionChangedAutonomousState:affectedChannels.some(c=>c!=='potential'),meaningfulErasure:removedMean>1e-12,samples:rows,frames,...(replayCheck?{replayCheck}:{})};
}
const experiments=[];for(let i=0;i<chosen.length;i++)experiments.push(await study(chosen[i],reference?.experiments[i]));

// A separate persistence check extends every retained Lenia recipe; it does not
// infer locomotion, reproduction or eternal stability from a finite run.
const longHorizon=[];
const continuity=reference?reference.longHorizon.map(x=>x.definition):atlas.filter(d=>d.family==='lenia');
for(let i=0;i<continuity.length;i++) {
 const definition=continuity[i],w=createWorld(definition),expected=reference?.longHorizon[i],targets=expected?expected.samples.map(x=>x.tick):[...new Set([definition.steps,Math.max(1200,definition.steps+500),Math.max(2000,definition.steps+1500)])].sort((a,b)=>a-b),samples=[];
 for(const tick of targets){const interval=Math.min(20,tick-w.tick);w.step(tick-interval-w.tick);const previous=w.field.slice();w.step(interval);samples.push({tick,activityInterval:interval,hash:w.hash(),metrics:measureWorld(w,previous)});}
 longHorizon.push({definition,samples,...(expected?{replayMatch:samples.every((s,j)=>s.hash===expected.samples[j]?.hash)}:{})});console.log(`${definition.id}: long horizon ${w.tick}, occupancy ${samples.at(-1).metrics.occupancy.toFixed(3)}, activity /20 ${samples.at(-1).metrics.activity.toFixed(6)}`);
}
const replayPassed=reference?experiments.every(e=>e.replayCheck.initialHash&&e.replayCheck.samples.every(s=>s.control&&s.disturbed))&&longHorizon.every(e=>e.replayMatch):null;
const report={schemaVersion:1,protocol:'central-disc-erasure-v1',engineVersion:ENGINE_VERSION,engineSourceSha256:sourceHash.digest('hex'),generatedAt:new Date().toISOString(),environment:{node:process.version,platform:process.platform,arch:process.arch,cpu:os.cpus()[0]?.model},interpretation:{occupancy:'Fraction of cells with selected scalar value >0.1. Region is fixed in world coordinates.',recovery:'Local mass/occupancy returning is regrowth. Equality to an evolving matched control is a separate question.',comparison:'Both branches start from the identical stored state including RNG. Only the explicit brush intervention differs. Agent branch RNG consumption may subsequently diverge.',limits:'Finite-horizon computational observations. No general claim of self-repair, attraction to a unique state, biological life, or statistical generality.'},experiments,longHorizon,...(reference?{replay:{reference:replayPath,passed:replayPassed}}:{})};
await writeFile(out,JSON.stringify(report,null,2)+'\n');
const headers=['id','family','interventionTick','after','regionCells','controlLocalMean','erasedLocalMean','controlLocalOccupancy','erasedLocalOccupancy','relativeToPreEraseMean','relativeToEvolvingControlMean','globalMeanAbsoluteDifference','regionalMeanAbsoluteDifference','controlHash','erasedHash'];
const csv=[headers.join(',')];for(const e of experiments)for(const s of e.samples)csv.push([e.definition.id,e.definition.family,e.intervention.tick,s.after,e.regionCells,s.controlLocal.mean,s.disturbedLocal.mean,s.controlLocal.occupancy,s.disturbedLocal.occupancy,s.localMeanFractionOfPreErase,s.localMeanFractionOfEvolvingControl,s.globalDifference.meanAbsolute,s.regionalDifference.meanAbsolute,s.controlHash,s.disturbedHash].map(v=>v===null?'':String(v)).join(','));
await writeFile(out.replace(/\.json$/,'')+'.csv',csv.join('\n')+'\n');
console.log(`Saved ${out}${reference?`; exact replay ${replayPassed?'PASS':'FAIL'}`:''}`);if(reference&&!replayPassed)process.exitCode=1;
