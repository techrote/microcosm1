import test from 'node:test';
import assert from 'node:assert/strict';
import {parseImport,csv,screenToCell,esc,slug} from '../src/ui/helpers.mjs';

test('import distinguishes replay definitions from exact checkpoints and rejects malformed envelopes',()=>{
  assert.equal(parseImport('{"schemaVersion":1,"family":"life"}').kind,'definition');
  assert.equal(parseImport('{"schemaVersion":1,"kind":"checkpoint"}').kind,'checkpoint');
  for(const input of ['null','[]','{','{"schemaVersion":2}','{}'])assert.throws(()=>parseImport(input));
  assert.throws(()=>parseImport(' '.repeat(32*1024*1024+1)),/32 MiB/);
});
test('measurement CSV preserves values, quoted descriptors and explicit sample intervals',()=>{
  const result=csv([{tick:32,activityInterval:32,activity:.04,reason:'tick, interval'},{tick:32,activityInterval:0,activity:.5,reason:'paint "point"'}]);
  assert.equal(result,'tick,activityInterval,activity,reason\r\n32,32,0.04,"tick, interval"\r\n32,0,0.5,"paint ""point"""\r\n');
  assert.equal(csv([]),'');
});
test('canvas coordinates respect pan, scaling and exclusive right/bottom boundaries',()=>{
  const rect={left:100,top:50,width:400,height:200};
  assert.deepEqual(screenToCell(300,150,rect,128,64),{x:64,y:32,inside:true});
  assert.equal(screenToCell(99,80,rect,128,64).inside,false);
  assert.equal(screenToCell(500,150,rect,128,64).inside,false);
  assert.equal(screenToCell(300,250,rect,128,64).inside,false);
});
test('imported names render as text and generate bounded portable export names',()=>{
  assert.equal(esc('<img src=x onerror="bad()">'), '&lt;img src=x onerror=&quot;bad()&quot;&gt;');
  assert.equal(slug('../../quiet reef / specimen'),'quiet-reef-specimen');
  assert.ok(slug('x'.repeat(200)).length<=70);
});
