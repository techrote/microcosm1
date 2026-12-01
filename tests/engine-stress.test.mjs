import test from 'node:test';
import assert from 'node:assert/strict';
import { FAMILIES, createExperiment, createWorld, restoreWorld } from '../src/engine/index.mjs';
import { Random } from '../src/engine/rng.mjs';

for(const family of Object.keys(FAMILIES)) test(`${family}: bounded parameter extremes and deterministic random interior remain finite`,()=>{
 const rng=new Random(8192026),descriptors=FAMILIES[family].parameters;
 const cases=['min','max','random','random','random'];
 for(let c=0;c<cases.length;c++) {
  const which=cases[c],parameters=Object.fromEntries(Object.entries(descriptors).map(([key,d])=>{
    let v=which==='min'?d.min:which==='max'?d.max:d.min+(d.max-d.min)*rng.next();
    if(d.integer) v=Math.round(v);return [key,v];
  }));
  const definition=createExperiment(family,{width:16,height:19,seed:527+c,boundary:c%2?'reflect':'wrap',parameters});
  const world=createWorld(definition);world.step(60);
  for(const field of Object.values(world.fields)) for(const v of field) assert.ok(Number.isFinite(v)&&v>=0&&v<=4,`${family} ${which} left bounds`);
  if(world.agents) for(let i=0;i<world.agents.x.length;i++) {assert.ok(world.agents.x[i]>=0&&world.agents.x[i]<16);assert.ok(world.agents.y[i]>=0&&world.agents.y[i]<19);}
  const resumed=restoreWorld(world.snapshot());world.step(3);resumed.step(3);assert.equal(world.hash(),resumed.hash());
 }
});

test('largest supported allocation is bounded; allocations above it are rejected',()=>{
 const world=createWorld(createExperiment('hybrid',{width:512,height:512,parameters:{agentCount:32768}}));
 assert.equal(world.field.length,262144);assert.equal(world.agents.x.length,32768);world.step();
 assert.throws(()=>createWorld(createExperiment('hybrid',{width:513,height:512})));
 assert.throws(()=>createWorld(createExperiment('physarum',{parameters:{agentCount:32769}})));
});
