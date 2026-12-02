import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,mkdir,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {collectModules,buildOffline,workerBundle} from '../tools/offline-bundle.mjs';
import {Script,createContext} from 'node:vm';
import {runCampaign} from '../src/discovery/index.mjs';
import {FAMILIES} from '../src/engine/index.mjs';

async function fixture(files,action){
  const root=await mkdtemp(join(tmpdir(),'microcosm-module-test-'));
  try{for(const [path,source]of Object.entries(files)){await mkdir(join(root,path,'..'),{recursive:true});await writeFile(join(root,path),source);}return await action(root);}finally{await rm(root,{recursive:true,force:true});}
}
test('offline graph preserves module source, named aliases, re-exports and shared dependency identity',async()=>{
  await fixture({'src/a.mjs':"import {x as y} from './b.mjs';\nimport {x} from './c.mjs';\nexport const answer=y+x;",'src/b.mjs':'export const x=21;','src/c.mjs':"export {x} from './b.mjs';"},async root=>{
    const first=await collectModules(root,['src/a.mjs']),second=await collectModules(root,['src/a.mjs']);
    assert.deepEqual(first,second);assert.equal(Object.keys(first).length,3);
    assert.equal(first['src/a.mjs'].dependencies['./b.mjs'],'src/b.mjs');
    assert.equal(first['src/c.mjs'].dependencies['./b.mjs'],'src/b.mjs');
    assert.equal(first['src/b.mjs'].source,'export const x=21;');
    assert.match(first['src/b.mjs'].sha256,/^[a-f0-9]{64}$/);
  });
});
test('offline graph fails closed on cycles and unsupported module forms',async()=>{
  await fixture({'src/a.mjs':"import {x} from './b.mjs';\nexport const y=1;",'src/b.mjs':"import {y} from './a.mjs';\nexport const x=2;"},root=>assert.rejects(collectModules(root,['src/a.mjs']),/cycle/));
  for(const source of ["import anything from './b.mjs';", "import * as all from './b.mjs';", "export default 3;", "import('remote');", "import {x} from 'remote';"]){
    await fixture({'src/a.mjs':source},root=>assert.rejects(collectModules(root,['src/a.mjs']),/Unsupported|relative/));
  }
  await fixture({'src/a.mjs':"import {x} from '../outside.mjs';",'outside.mjs':'export const x=1;'},root=>assert.rejects(collectModules(root,['src/a.mjs']),/escapes/));
});
test('offline delivery is byte-reproducible and embeds every actual Atlas image and source module',async()=>{
  const root=resolve(fileURLToPath(new URL('..',import.meta.url))),out=await mkdtemp(join(tmpdir(),'microcosm-offline-test-'));
  try{
    const a=await buildOffline(root,out),first=await readFile(join(out,'MICROCOSM.html'),'utf8');
    const b=await buildOffline(root,out),second=await readFile(join(out,'MICROCOSM.html'),'utf8');
    assert.equal(first,second);assert.deepEqual(a,b);assert.ok(a.atlasCount>=7);assert.ok(a.moduleCount>=15);
    const json=first.match(/<script id="microcosm-package" type="application\/json">([\s\S]*?)<\/script>/)[1],pack=JSON.parse(json);
    assert.equal(pack.atlas.length,a.atlasCount);assert.equal(Object.keys(pack.thumbnails).length,a.atlasCount);
    assert.equal(pack.stencils.length,6);assert.equal(a.stencilCount,6);assert.equal(Object.keys(a.stencilSourceHashes).length,6);
    for(const definition of pack.atlas){const image=Buffer.from(pack.thumbnails[definition.id].split(',')[1],'base64');assert.equal(image.subarray(1,4).toString('ascii'),'PNG');}
    assert.equal(pack.modules['src/engine/chemistry.mjs'].source,await readFile(join(root,'src/engine/chemistry.mjs'),'utf8'));
    assert.ok(!first.includes('src="src/ui/app.mjs"'));assert.ok(!first.includes('href="styles/laboratory.css"'));
  }finally{await rm(out,{recursive:true,force:true});}
});

test('packaged classic worker exactly reproduces native search across all registered families',async()=>{
  const root=resolve(fileURLToPath(new URL('..',import.meta.url)));
  const modules=await collectModules(root,['src/ui/discovery-worker.mjs']);
  const source=workerBundle(modules),messages=[];
  const self={postMessage:message=>messages.push(message)};
  new Script(source).runInContext(createContext({self,setTimeout,structuredClone,TextEncoder,TextDecoder}));
  const config={id:'offline-worker-equivalence',seed:22019,families:Object.keys(FAMILIES),candidates:Object.keys(FAMILIES).length,steps:24,width:16,height:16,retain:7,strategy:'latin'};
  const expected=await runCampaign(config);
  await self.onmessage({data:{type:'run',config}});
  const actual=messages.find(message=>message.type==='report');
  assert.ok(actual,'worker must return a full campaign report');
  assert.deepEqual(JSON.parse(JSON.stringify(actual.report)),expected);
  assert.equal(actual.report.summary.failed,0);
  assert.ok(messages.some(message=>message.type==='complete'));
  assert.ok(!messages.some(message=>message.type==='error'));
});
