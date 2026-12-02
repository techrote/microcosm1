import test from 'node:test';
import assert from 'node:assert/strict';
import {createExperiment,createWorld,FAMILIES} from '../src/engine/index.mjs';
import {createSession,restoreSession,replaySession,replaySessionAsync,SESSION_LIMITS} from '../src/engine/continuity.mjs';
import {captureStencil,transformStencil} from '../src/engine/stencils.mjs';

test('multi-field capture, transform, stamping and later evolution replay exactly in every family', async()=>{
 for(const family of Object.keys(FAMILIES)){
  const d=createExperiment(family,{width:32,height:32,seed:881}),source=createWorld(d);source.step(12);
  const patch=transformStencil(captureStencil(source,{x:3,y:4,width:10,height:12}),{quarterTurns:1,flipX:true});
  const session=createSession(d);session.step(3);session.stamp(patch,27,26);session.step(7);
  const doc=session.document(),restored=restoreSession(JSON.stringify(doc));
  assert.equal(replaySession(doc).hash,session.world.hash(),family);
  const asyncResult=await replaySessionAsync(doc,{yieldControl:async()=>{},batchTicks:3});assert.equal(asyncResult.hash,session.world.hash());
  restored.step(10);session.step(10);assert.equal(restored.world.hash(),session.world.hash(),family+' continuation');
 }
});

test('failed derived refresh rolls back all stamped fields without recording a partial event',()=>{
 const d=createExperiment('symbiotic-matter',{width:32,height:32,seed:719}),source=createWorld(d);source.step(20);
 const patch=captureStencil(source,{x:0,y:0,width:12,height:12}),session=createSession(d),hash=session.world.hash();
 session.world._refreshPaint=()=>{throw new Error('injected refresh fault');};
 assert.throws(()=>session.stamp(patch,8,8),/refresh fault/);
 assert.equal(session.world.hash(),hash);assert.equal(session.events.length,0);assert.equal(session.status,'ready');
 session.stamp(patch,8,8);const recorded=session.events[0].stencil.fields.a[0];patch.fields.a[0]=.123;
 assert.equal(session.events[0].stencil.fields.a[0],recorded);assert.equal(replaySession(session.document()).hash,session.world.hash());
});

test('restored history and new stamps share one cumulative payload budget before mutation',()=>{
 const d=createExperiment('phase-ocean',{width:32,height:32,seed:91}),source=createWorld(d);source.step(3);
 const patch=captureStencil(source,{x:0,y:0,width:32,height:32}),session=createSession(d);session.stamp(patch,0,0);
 const doc=session.document(),event=doc.events[0],bytes=new TextEncoder().encode(JSON.stringify(event)).length;
 const count=Math.floor(SESSION_LIMITS.historyBytes/bytes);doc.events=Array(count).fill(event);
 const restored=restoreSession(doc),hash=restored.world.hash(),history=restored.events.length;
 assert.throws(()=>restored.stamp(patch,0,0),/payload exceeds/);
 assert.equal(restored.world.hash(),hash);assert.equal(restored.events.length,history);
 doc.events.push(event);assert.throws(()=>restoreSession(doc),/payload exceeds/);
 restored.rebaseHistory();restored.stamp(patch,0,0);assert.equal(replaySession(restored.document()).hash,hash);
});
