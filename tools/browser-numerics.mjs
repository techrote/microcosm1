#!/usr/bin/env node
import { writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { FAMILIES, createExperiment, createWorld } from '../src/engine/index.mjs';
const playwright=await import(process.env.MICROCOSM_PLAYWRIGHT_MODULE||'playwright');
const targets=[{name:'chromium',path:process.env.MICROCOSM_CHROMIUM_EXECUTABLE},{name:'firefox',path:process.env.MICROCOSM_FIREFOX_EXECUTABLE}].filter(t=>t.path);
if(!targets.length)throw new Error('Set MICROCOSM_CHROMIUM_EXECUTABLE or MICROCOSM_FIREFOX_EXECUTABLE');
const definitions=Object.keys(FAMILIES).map(f=>createExperiment(f,{width:48,height:48,seed:7419,parameters:FAMILIES[f].parameters.agentCount?{agentCount:300}: {}}));
const node=definitions.map(d=>{const w=createWorld(d);w.step(160);return {family:d.family,hash:w.hash(),values:Array.from(w.field)};});
const results=[];
let server;
if(!process.env.MICROCOSM_BASE_URL){server=spawn(process.execPath,['tools/serve.mjs'],{stdio:['ignore','pipe','pipe']});await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);server.once('exit',code=>reject(new Error(`Server exited ${code}`)));});}
try {
for(const target of targets){
 const browser=await playwright[target.name].launch({executablePath:target.path,headless:true,args:target.name==='chromium'?['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']:[]});
 try{
  const page=await browser.newPage({viewport:null});await page.goto(process.env.MICROCOSM_BASE_URL||'http://127.0.0.1:4173');
  const measured=await page.evaluate(async definitions=>{
   const {createWorld,restoreWorld}=await import('/src/engine/index.mjs');
   return definitions.map(d=>{const a=createWorld(d),b=createWorld(d);a.step(160);b.step(160);const hash=a.hash(),values=Array.from(a.field),sameSeed=hash===b.hash();const c=restoreWorld(JSON.parse(JSON.stringify(a.snapshot())));a.step(31);c.step(31);return {family:d.family,hash,values,sameSeed,checkpointContinuation:a.hash()===c.hash()};});
  },definitions);
  for(const r of measured){const n=node.find(x=>x.family===r.family);let mae=0,max=0;for(let i=0;i<r.values.length;i++){const d=Math.abs(r.values[i]-n.values[i]);mae+=d;max=Math.max(max,d);}delete r.values;results.push({...r,browser:target.name,browserVersion:await browser.version(),nodeHash:n.hash,nodeExactMatch:r.hash===n.hash,meanAbsoluteFieldDifference:mae/(48*48),maxAbsoluteFieldDifference:max});}
 }finally{await browser.close();}
}
} finally { server?.kill(); }
await mkdir('evidence',{recursive:true});const report={timestamp:new Date().toISOString(),node:process.version,dimensions:[48,48],seed:7419,ticks:160,continuationTicks:31,results,scope:'Hosted headless browser numerical execution; not owner graphics or interaction performance.'};
await writeFile(resolve('evidence/browser-numerics.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
if(results.some(r=>!r.sameSeed||!r.checkpointContinuation))process.exitCode=1;
