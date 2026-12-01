#!/usr/bin/env node
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createExperiment, createWorld, ENGINE_VERSION } from '../src/engine/index.mjs';
import { measureWorld } from '../src/discovery/index.mjs';
import { colorize } from '../src/render/color.mjs';
import { encodePNG } from './png.mjs';
const out=resolve(process.argv[2]||'evidence/hybrid-ablation');await mkdir(out,{recursive:true});
const base=createExperiment('hybrid',{seed:41517,width:96,height:96,steps:800,parameters:{agentCount:1800}});
const cases=[{id:'coupled',patch:{}},{id:'no-agent-to-chemistry',patch:{chemicalDeposit:0,trailFeed:0}},{id:'no-chemistry-to-agents',patch:{chemistrySense:0}},{id:'uncoupled',patch:{chemistrySense:0,chemicalDeposit:0,trailFeed:0}}];
const results=[],worlds=[];
for(const condition of cases){
  const definition=createExperiment('hybrid',{...base,id:condition.id,name:condition.id,parameters:{...base.parameters,...condition.patch},provenance:{experiment:'bidirectional-coupling-ablation',qualification:'observed',controlSeed:base.seed}});
  const w=createWorld(definition);w.step(780);const previous=w.field.slice();w.step(20);
  await writeFile(resolve(out,condition.id+'.png'),encodePNG(w.width,w.height,colorize(w,{...definition.render,gain:2.5}),3));
  worlds.push(w);results.push({id:condition.id,definition,hash:w.hash(),tick:w.tick,activityInterval:20,metrics:measureWorld(w,previous)});
}
function difference(a,b){let chemical=0,trail=0,position=0;for(let i=0;i<a.field.length;i++){chemical+=Math.abs(a.fields.v[i]-b.fields.v[i]);trail+=Math.abs(a.fields.trail[i]-b.fields.trail[i]);}for(let i=0;i<a.agents.x.length;i++){let dx=Math.abs(a.agents.x[i]-b.agents.x[i]),dy=Math.abs(a.agents.y[i]-b.agents.y[i]);dx=Math.min(dx,a.width-dx);dy=Math.min(dy,a.height-dy);position+=dx*dx+dy*dy;}return {activatorMeanAbsoluteDifference:chemical/a.field.length,trailMeanAbsoluteDifference:trail/a.field.length,agentRMSDisplacementCells:Math.sqrt(position/a.agents.x.length)};}
const comparisons=results.slice(1).map((r,i)=>({reference:'coupled',condition:r.id,...difference(worlds[0],worlds[i+1])}));
const report={schemaVersion:1,engineVersion:ENGINE_VERSION,experiment:'bidirectional-coupling-ablation',seed:base.seed,width:96,height:96,ticks:800,results,comparisons,interpretation:'Paired seeded interventions quantify whether changing each coupling direction changes the state. Differences establish implemented causal influence for this setting, not an evolutionary advantage, biological mechanism, or general phase classification.'};
await writeFile(resolve(out,'ablation.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({out,comparisons},null,2));
