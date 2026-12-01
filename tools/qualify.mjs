#!/usr/bin/env node
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cpus, platform, arch } from 'node:os';
import { performance } from 'node:perf_hooks';
import { execFileSync } from 'node:child_process';
import { ENGINE_VERSION, FAMILIES, validateExperiment, createWorld, restoreWorld } from '../src/engine/index.mjs';
import { measureWorld, runCampaign } from '../src/discovery/index.mjs';
const root=resolve(fileURLToPath(new URL('..',import.meta.url))),args=process.argv.slice(2),quick=args.includes('--quick');
const outIndex=args.indexOf('--out'),out=resolve(outIndex>=0?args[outIndex+1]:'evidence/qualification.json');
const atlas=JSON.parse(await readFile(resolve(root,'atlas/index.json'),'utf8'));
const started=performance.now(),results=[],seen=new Set(),failures=[];
let commit='unavailable';try{commit=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();}catch{}
for(const d of atlas){
  try{
    validateExperiment(d);if(seen.has(d.id))throw new Error('Duplicate id');seen.add(d.id);
    const selected=!quick||!results.some(r=>r.family===d.family&&r.reproduced);
    const result={id:d.id,family:d.family,validated:true,reproduced:false};
    if(selected){
      const a=createWorld(d),b=createWorld(d),steps=quick?Math.min(d.steps??100,120):(d.steps??500);
      a.step(steps);b.step(steps);if(a.hash()!==b.hash())throw new Error('Seeded replay mismatch');
      const saved=JSON.parse(JSON.stringify(a.snapshot())),restored=restoreWorld(saved);
      if(a.hash()!==restored.hash())throw new Error('Snapshot roundtrip mismatch');
      a.step(17);restored.step(17);if(a.hash()!==restored.hash())throw new Error('Continuation mismatch');
      const metrics=measureWorld(b);if(Object.values(metrics).some(v=>typeof v==='number'&&!Number.isFinite(v)))throw new Error('Nonfinite metric');if(!metrics.bounded)throw new Error('Scalar state outside model domain');
      result.reproduced=true;result.tick=b.tick;result.hash=b.hash();result.snapshotContinuationTicks=17;result.metrics=metrics;
      const expected=d.provenance?.stateHash||d.provenance?.hash||d.observation?.stateHash;
      if(expected&&!quick){result.recordedHash=expected;result.recordedHashMatches=expected===b.hash();if(!result.recordedHashMatches)throw new Error('Recorded Atlas hash mismatch');}
    }
    results.push(result);console.log(`PASS ${d.id}${selected?' · replay + checkpoint':''}`);
  }catch(error){failures.push({id:d.id,error:error.message});console.error(`FAIL ${d.id}: ${error.message}`);}
}
const campaignConfig={id:'qualification-replay',seed:2049,families:['gray-scott','cyclic','physarum'],candidates:6,steps:quick?20:80,width:32,height:32,strategy:'novelty',retain:3};
let campaign;
try{
  const a=await runCampaign(campaignConfig),b=await runCampaign(campaignConfig);
  const stable=r=>({candidates:(r.results||r.candidates||[]).map(x=>({hash:x.hash,metrics:x.metrics,retained:x.retained,error:x.error})),retained:r.retained});
  if(JSON.stringify(stable(a))!==JSON.stringify(stable(b)))throw new Error('Campaign replay differs');
  campaign={config:campaignConfig,deterministic:true,summary:a.summary};
}catch(error){campaign={config:campaignConfig,deterministic:false,error:error.message};failures.push({id:'campaign',error:error.message});}
const report={schemaVersion:1,mission:'MICROCOSM-GENESIS-001',timestamp:new Date().toISOString(),engineVersion:ENGINE_VERSION,sourceCommit:commit,mode:quick?'quick':'full',environment:{node:process.version,platform:platform(),architecture:arch(),cpu:cpus()[0]?.model,visibleLogicalCPUs:cpus().length},atlasCount:atlas.length,familyCount:Object.keys(FAMILIES).length,elapsedMs:performance.now()-started,pass:failures.length===0,results,campaign,failures,scope:'CPU software qualification. Physical owner browser performance and biological interpretations are unverified.'};
await mkdir(dirname(out),{recursive:true});await writeFile(out,JSON.stringify(report,null,2)+'\n');
console.log(`${report.pass?'PASS':'FAIL'} · ${atlas.length} definitions · ${results.filter(r=>r.reproduced).length} reproduced · ${out}`);
if(!report.pass)process.exitCode=1;
