import test from 'node:test';
import assert from 'node:assert/strict';
import {createExperiment,createWorld} from '../src/engine/index.mjs';
import {runCampaign,validateCampaign,mutateExperiment,selectDiverse} from '../src/discovery/index.mjs';

test('campaign validation bounds work, memory and malformed ranges',()=>{
  for(const config of [{candidates:0},{steps:Infinity},{width:2048},{seed:-1},{families:['unknown']},{strategy:'magic'},{candidates:512,width:256,height:256,steps:20000},{ranges:{'gray-scott':{notAParameter:[0,1]}}}])assert.throws(()=>validateCampaign(config));
});
test('same bounded campaign reproduces complete report and retained provenance',async()=>{
  const config={id:'test-replay',seed:102,families:['gray-scott','cyclic'],candidates:4,steps:12,width:16,height:16,retain:3,strategy:'novelty',sampleEvery:4};
  const first=await runCampaign(config),second=await runCampaign(config);
  assert.deepEqual(first,second);assert.equal(first.summary.completed,4);assert.equal(first.summary.failed,0);
  for(const result of first.results){const world=createWorld(result.definition);world.step(12);assert.equal(world.hash(),result.hash);}
  for(const definition of first.retained){assert.equal(definition.provenance.campaign,'test-replay');assert.equal(definition.observation.tick,12);}
});
test('cancellation preserves completed candidates and does not retain partial worlds',async()=>{
  let stop=false;
  const report=await runCampaign({families:['cyclic'],candidates:5,steps:10,width:16,height:16,retain:2},{onProgress:()=>{stop=true;},shouldStop:()=>stop});
  assert.equal(report.summary.completed,1);assert.equal(report.summary.cancelled,true);
});
test('mutation reproducible and does not alter parent',()=>{
  const parent=createExperiment('gray-scott'),copy=structuredClone(parent);
  assert.deepEqual(mutateExperiment(parent,55),mutateExperiment(parent,55));assert.deepEqual(parent,copy);
  assert.equal(mutateExperiment(parent,55).provenance.parent,parent.id);
});
test('retention eliminates identical scalar signatures regardless of palette',()=>{
  const base={status:'ok',score:0.5,classification:'stationary',features:[0.2,0.3],signature:'same',definition:{family:'gray-scott'}};
  const selected=selectDiverse([{...base,index:0},{...base,index:1,score:0.6}],3);
  assert.equal(selected.length,1);assert.equal(selected[0].index,1);
});
test('grid order covers every explicit parameter combination',async()=>{
  const report=await runCampaign({id:'tiny-grid',families:['gray-scott'],strategy:'grid',grid:{feed:[0.03,0.04],kill:[0.055,0.06]},candidates:4,steps:1,width:16,height:16,retain:1});
  assert.deepEqual(report.results.map(r=>[r.definition.parameters.feed,r.definition.parameters.kill]),[[0.03,0.055],[0.04,0.055],[0.03,0.06],[0.04,0.06]]);
});
test('Latin marginals occupy every stratum within each family',async()=>{
 const report=await runCampaign({id:'latin-test',families:['gray-scott','barkley'],strategy:'latin',candidates:6,steps:1,width:16,height:16,retain:1,ranges:{'gray-scott':{feed:[0.03,0.06]}}});
 const strata=report.results.filter(r=>r.definition.family==='gray-scott').map(r=>Math.floor((r.definition.parameters.feed-.03)/.03*3)).sort();
 assert.deepEqual(strata,[0,1,2]);
});
test('reported activity interval reflects a shorter final sampling window',async()=>{
 const report=await runCampaign({families:['cyclic'],candidates:1,steps:10,sampleEvery:4,width:16,height:16,retain:1});
 assert.deepEqual(report.results[0].samples.map(s=>s.activityInterval),[0,4,4,2]);
 for(const def of report.retained)assert.equal(def.observation.activityInterval,2);
});
test('grid holds initial seed and initialization fixed to isolate parameters',async()=>{
 const report=await runCampaign({seed:822,families:['gray-scott'],strategy:'grid',grid:{feed:[.02,.04]},candidates:2,steps:1,width:16,height:16,retain:1});
 assert.deepEqual(report.results.map(r=>r.definition.seed),[822,822]);
 assert.deepEqual(report.results[0].definition.initialization,report.results[1].definition.initialization);
});
test('stop callback is polled inside a candidate rather than only between candidates',async()=>{
 let polls=0;
 const report=await runCampaign({families:['cyclic'],candidates:1,steps:301,sampleEvery:301,width:16,height:16,retain:1},{shouldStop:()=>++polls>=4});
 assert.equal(report.summary.completed,0);assert.equal(report.summary.cancelled,true);assert.ok(polls>=4);
});
test('mutated definitions discard stale measured evidence from the parent',()=>{
 const parent=createExperiment('gray-scott',{metrics:{mean:.2},observation:{stateHash:'old'}});
 const mutation=mutateExperiment(parent,72);
 assert.equal(mutation.metrics,undefined);assert.equal(mutation.observation,undefined);assert.equal(parent.observation.stateHash,'old');
});
