import test from 'node:test';
import assert from 'node:assert/strict';
import {parseImport,csv,screenToCell,esc,slug,readJsonFile} from '../src/ui/helpers.mjs';
import {gzipSync} from 'node:zlib';
import {balancedDefinitions,archivePage} from '../src/ui/archive-view.mjs';

test('import distinguishes replay definitions from exact checkpoints and rejects malformed envelopes',()=>{
  assert.equal(parseImport('{"schemaVersion":1,"family":"life"}').kind,'definition');
  assert.equal(parseImport('{"schemaVersion":1,"kind":"checkpoint"}').kind,'checkpoint');
  assert.equal(parseImport('{"schemaVersion":2,"family":"lenia","numerics":{"schemaVersion":1,"convolution":"fft64-v1"}}').kind,'definition');
  for(const input of ['null','[]','{','{"schemaVersion":2}','{}'])assert.throws(()=>parseImport(input));
  assert.throws(()=>parseImport(' '.repeat(32*1024*1024+1)),/32 MiB/);
});
test('archive pagination gives every family visibility without comparing incompatible quality scales',()=>{
 const defs=Array.from({length:20},(_,i)=>({id:'a'+i,family:'lenia',provenance:{retention:{quality:1-i/100}}}));
 defs.push({id:'b0',family:'phase-ocean',provenance:{retention:{quality:.01}}},{id:'c0',family:'life',provenance:{retention:{quality:.02}}});
 const input=JSON.stringify(defs),view=archivePage(defs,{pageSize:8});
 assert.equal(new Set(view.definitions.slice(0,3).map(d=>d.family)).size,3);assert.equal(view.pages,3);
 assert.deepEqual(archivePage(defs,{family:'phase-ocean'}).definitions.map(d=>d.id),['b0']);
 assert.equal(archivePage(defs,{page:99}).page,2);assert.equal(balancedDefinitions(defs).length,defs.length);assert.equal(JSON.stringify(defs),input);
});
test('archive JSON and gzip decode identically and enforce decompressed byte budgets',async()=>{
 const value={label:'δ · finite worlds',results:[1,2,3]},bytes=Buffer.from(JSON.stringify(value));
 assert.deepEqual(await readJsonFile(new File([bytes],'archive.json')),value);
 assert.deepEqual(await readJsonFile(new File([gzipSync(bytes)],'archive.json.gz')),value);
 await assert.rejects(readJsonFile(new File([gzipSync(Buffer.from('x'.repeat(100000)))],'oversize.json.gz'),{maxBytes:1024}),/Decompressed file/);
 await assert.rejects(readJsonFile(new File([gzipSync(bytes).subarray(0,9)],'broken.gz')));
 await assert.rejects(readJsonFile(new File(['invalid'],'broken.json')));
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
