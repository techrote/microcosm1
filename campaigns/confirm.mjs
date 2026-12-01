import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createWorld,ENGINE_VERSION} from '../src/engine/index.mjs';
import {measureWorld,classifyMetrics} from '../src/discovery/index.mjs';
const input=process.argv[2]??'atlas/candidate-review.json';
const definitions=JSON.parse(await readFile(input,'utf8'));
const results=[];
for(const definition of definitions){
  const world=createWorld(definition), horizon=Math.max(definition.steps*3,definition.family==='gray-scott'?3200:1200), interval=Math.max(1,Math.floor(horizon/24));
  let previous=world.field.slice();const samples=[{tick:0,activityInterval:0,...measureWorld(world)}];
  for(let tick=0;tick<horizon;){const count=Math.min(interval,horizon-tick);world.step(count);tick+=count;samples.push({tick,activityInterval:count,...measureWorld(world,previous)});previous=world.field.slice();}
  const metrics=samples.at(-1);results.push({id:definition.id,definition,horizon,hash:world.hash(),classification:classifyMetrics(metrics),metrics,samples});
  console.error(`${definition.id}: ${classifyMetrics(metrics)} at ${horizon}`);
}
await mkdir('campaigns/results',{recursive:true});
const output=process.argv[3]??'campaigns/results/genesis-long-horizon.json';
await writeFile(output,JSON.stringify({schemaVersion:1,engineVersion:ENGINE_VERSION,protocol:'Continuation from seed through at least three observation horizons; scalar metrics every horizon/24 ticks.',results},null,2)+'\n');
console.log(output);
