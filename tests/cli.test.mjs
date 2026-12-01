import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createExperiment, createWorld, restoreWorld } from '../src/engine/index.mjs';
const root=resolve(fileURLToPath(new URL('..',import.meta.url))),cli=join(root,'tools/lab.mjs');
test('headless run exports usable PNG, CSV, definition and exact checkpoint',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'microcosm-cli-'));
 try{
  execFileSync(process.execPath,[cli,'run','gray-scott','--steps','24','--size','32','--seed','71','--out',dir],{cwd:root});
  const result=JSON.parse(await readFile(join(dir,'result.json'),'utf8'));
  const checkpoint=JSON.parse(await readFile(join(dir,'checkpoint.json'),'utf8'));
  const restored=restoreWorld(checkpoint),reference=createWorld(createExperiment('gray-scott',{width:32,height:32,seed:71}));reference.step(24);
  assert.equal(result.hash,reference.hash());assert.equal(restored.hash(),reference.hash());
  restored.step(19);reference.step(19);assert.equal(restored.hash(),reference.hash());
  const png=await readFile(join(dir,'specimen.png'));assert.equal(png.toString('ascii',1,4),'PNG');
  const csv=await readFile(join(dir,'metrics.csv'),'utf8');assert.match(csv,/activityInterval/);assert.match(csv,/entropy/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('CLI refuses invalid input with a nonzero exit and useful diagnostic',()=>{
 const result=spawnSync(process.execPath,[cli,'run','gray-scott','--size','999999'],{cwd:root,encoding:'utf8'});
 assert.notEqual(result.status,0);assert.match(result.stderr,/size/);
});
test('CLI help remains available without a browser',()=>{
 const output=execFileSync(process.execPath,[cli,'help'],{cwd:root,encoding:'utf8'});assert.match(output,/checkpoint/);assert.match(output,/search/);
});
