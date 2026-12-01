#!/usr/bin/env node
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {runCampaign} from '../src/discovery/index.mjs';
import {validateHeadlessCampaign} from './campaign-budget.mjs';

const args=process.argv.slice(2);
if(!args.length||args.includes('--help')) {
  console.log('Usage: node tools/discover.mjs CONFIG.json [OUTPUT.json]\nRun a bounded reproducible campaign. Candidate progress goes to stderr; report JSON is saved.');
} else {
  try {
    const config=JSON.parse(await readFile(resolve(args[0]),'utf8'));
    const output=resolve(args[1]??`output/${config.id??'campaign'}.json`);
    const report=await runCampaign(validateHeadlessCampaign(config),{onProgress:({completed,total,candidate})=>console.error(`[${completed}/${total}] ${candidate.definition?.family??'invalid'} ${candidate.status} ${candidate.classification??candidate.error} score=${candidate.score?.toFixed(4)??'-'}`)});
    await mkdir(dirname(output),{recursive:true});await writeFile(output,JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify({output,...report.summary}));
  }catch(error){console.error(error.message);process.exitCode=1;}
}
