import test from 'node:test';
import assert from 'node:assert/strict';
import {createExperiment, createWorld} from '../src/engine/index.mjs';
import {createSession, restoreSession, replaySession, replaySessionAsync, SESSION_LIMITS} from '../src/engine/continuity.mjs';
const definition = family => createExperiment(family,{width:32,height:32,seed:2718});
test('guarded sessions preserve every historical trajectory',()=>{
 for(const family of ['gray-scott','barkley','life','cyclic','lenia','physarum','hybrid']){
  const d=definition(family),w=createWorld(d),s=createSession(d); w.step(50);s.step(50);assert.equal(w.hash(),s.world.hash(),family);
 }
});
test('interventions and edited dt replay with exact accumulated time',()=>{
 const s=createSession(definition('gray-scott'));s.step(10);let expected=s.elapsedTime;
 s.setParameter('dt',.2);s.paint(10,12,3,.75,'v');s.step(7);s.setParameter('dt',.6);s.step(3);
 for(let i=0;i<7;i++)expected+=.2;for(let i=0;i<3;i++)expected+=.6;assert.equal(s.elapsedTime,expected);
 const doc=JSON.parse(JSON.stringify(s.document())),r=restoreSession(doc);assert.equal(replaySession(doc).hash,s.world.hash());
 r.step(20);s.step(20);assert.equal(r.world.hash(),s.world.hash());
});
test('partial throwing tick restores fields, agents, RNG, clock and identity',()=>{
 const s=createSession(definition('hybrid'));s.step(5);const w=s.world,h=w.hash(),t=s.elapsedTime;
 w.step=function(){this.fields.v[1]=NaN;this.agents.x[0]=0;this._rng.state++;this.tick++;throw new Error('injected');};
 assert.throws(()=>s.step(),/last valid state was restored/);assert.equal(s.status,'recovered');assert.equal(s.world,w);assert.equal(w.hash(),h);assert.equal(s.elapsedTime,t);s.step();assert.equal(s.status,'ready');
});
test('nonthrowing corruption is contained; preexisting invalid state honestly halts',()=>{
 const s=createSession(definition('life')),h=s.world.hash();s.world.step=function(){this.field[0]=Infinity;this.tick++;};
 assert.throws(()=>s.step(),/restored/);assert.equal(s.world.hash(),h);s.world.field[0]=NaN;
 assert.throws(()=>s.step(),/HALTED/);assert.equal(s.status,'halted');assert.throws(()=>s.document(),/halted/);
});
test('unguarded failure cannot be labeled recovered',()=>{
 const s=createSession(definition('life'),{guarded:false});s.world.step=()=>{throw new Error('failed');};
 assert.throws(()=>s.step(),/HALTED/);assert.equal(s.lastFailure.recovered,false);
});
test('invalid edits and full history reject before mutation',()=>{
 const s=createSession(definition('lenia')),h=s.world.hash();assert.throws(()=>s.paint(2,2,4,.5,'potential'));assert.throws(()=>s.setParameter('dt',NaN));
 assert.equal(s.world.hash(),h);assert.equal(s.events.length,0);s.events.length=SESSION_LIMITS.events;
 assert.throws(()=>s.paint(2,2,4,.5),/history is full/);assert.equal(s.world.hash(),h);s.rebaseHistory();assert.equal(s.events.length,0);
});
test('checkpoint-origin clock is relative and survives history rebasing',()=>{
 const w=createWorld(definition('life'));w.step(30);const s=createSession(w);assert.equal(s.timeFromSeed,false);
 s.step(10);s.paint(5,5,2,1);s.rebaseHistory();s.step(5);assert.equal(s.elapsedTime,15);assert.equal(s.originTime,10);assert.equal(replaySession(s.document()).verified,true);
});
test('tampered history time, values and final identity fail verification',()=>{
 const s=createSession(definition('gray-scott'));s.step(2);s.paint(4,4,1,.8);s.step(2);
 let d=s.document();d.events[0].time+=.01;assert.throws(()=>replaySession(d),/model time/);
 d=s.document();d.events[0].value=.1;assert.throws(()=>replaySession(d),/does not reproduce/);
 d=s.document();d.finalHash='incorrect';assert.throws(()=>restoreSession(d),/fingerprint/);
});
test('batched painted paths retain every intervention and replay exact derived fields',()=>{
 const s=createSession(definition('symbiotic-matter'));s.step(3);
 const points=[{x:4,y:5},{x:6,y:5},{x:8,y:5},{x:10,y:6}];s.paintStroke(points,2,.7,'a');s.step(8);
 assert.equal(s.events.length,points.length);assert.equal(replaySession(s.document()).hash,s.world.hash());
 const hash=s.world.hash(),history=s.events.length;
 assert.throws(()=>s.paintStroke([{x:8,y:8},{x:NaN,y:9}],2,.5,'a'));
 assert.equal(s.world.hash(),hash);assert.equal(s.events.length,history);
 s.world.paintBatch=function(){this.fields.a[0]=NaN;throw new Error('partial stroke');};
 assert.throws(()=>s.paintStroke(points,2,.9,'a'),/partial stroke/);
 assert.equal(s.world.hash(),hash);assert.equal(s.events.length,history);assert.equal(s.status,'ready');s.step();
});
test('bounded async replay matches edited time and is cancellable without changing the source',async()=>{
 const s=createSession(definition('phase-ocean'));s.step(12);s.setParameter('dt',.12);s.paintStroke([[4,4],[6,5],[8,6]],2,.75,'intrinsic');s.step(21);
 const doc=s.document(),text=JSON.stringify(doc),progress=[];
 const result=await replaySessionAsync(doc,{batchTicks:3,yieldControl:async()=>{},onProgress:p=>progress.push(p)});
 assert.equal(result.hash,replaySession(doc).hash);assert.equal(result.session.elapsedTime,s.elapsedTime);assert.equal(result.cancelled,false);assert.ok(progress.length>10);
 let stop=false;const partial=await replaySessionAsync(doc,{batchTicks:2,yieldControl:async()=>{},shouldStop:()=>stop,onProgress:p=>{if(p.completed>=8)stop=true;}});
 assert.equal(partial.cancelled,true);assert.equal(partial.verified,false);assert.ok(partial.session.world.tick<doc.checkpoint.tick);assert.equal(JSON.stringify(doc),text);assert.equal(s.world.hash(),doc.finalHash);
 await assert.rejects(replaySessionAsync(doc,{batchTicks:0}),/Replay batch ticks/);
});
test('discrete state violations are contained instead of accepted as finite fields',()=>{
 for(const family of ['life','cyclic']){
  const s=createSession(definition(family)),hash=s.world.hash();
  s.world.step=function(){this.field[3]=.123456;this.tick++;};
  assert.throws(()=>s.step(),/restored/);assert.equal(s.world.hash(),hash);assert.equal(s.status,'recovered');
 }
});
test('a recording cannot silently change numerical implementation at its origin',()=>{
 const s=createSession(createExperiment('lenia',{width:32,height:32,seed:11,numerics:{schemaVersion:1,convolution:'fft64-v1'}}));s.step(3);
 const doc=s.document();delete doc.origin.definition.numerics;doc.origin.definition.schemaVersion=1;
 assert.throws(()=>restoreSession(doc),/numerical implementation/);
});
