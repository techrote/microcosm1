import {writeFile} from 'node:fs/promises';
const campaigns=[
  {id:'genesis-chemistry-latin',seed:120106,families:['gray-scott'],strategy:'latin',candidates:48,steps:1600,width:96,height:96,retain:10,sampleEvery:100,ranges:{'gray-scott':{feed:[0.018,0.06],kill:[0.047,0.068],diffusionU:[1,1],diffusionV:[0.5,0.5],anisotropy:[-0.4,0.4],feedGradient:[-0.006,0.006]}}},
  {id:'genesis-waves-latin',seed:120107,families:['barkley','cyclic'],strategy:'latin',candidates:32,steps:420,width:96,height:96,retain:10,sampleEvery:35},
  {id:'genesis-continuous-latin',seed:120108,families:['lenia'],strategy:'latin',candidates:36,steps:320,width:64,height:64,retain:8,sampleEvery:32,ranges:{lenia:{radius:[4,6],mu:[0.12,0.35],sigma:[0.018,0.09],dt:[0.06,0.16]}}},
  {id:'genesis-ecologies-novelty',seed:120109,families:['physarum','hybrid'],strategy:'novelty',candidates:40,steps:700,width:96,height:96,retain:12,sampleEvery:50,mutationStrength:0.18},
];
for(const config of campaigns)await writeFile(new URL(`${config.id}.json`,import.meta.url),JSON.stringify(config,null,2)+'\n');
console.log('Prepared '+campaigns.length+' bounded campaign definitions.');
