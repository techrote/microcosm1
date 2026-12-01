import{writeFile}from'node:fs/promises';
import{createExperiment,createWorld,ENGINE_VERSION}from'../src/engine/index.mjs';
import{measureWorld,classifyMetrics}from'../src/discovery/index.mjs';
const specs=[
['life','glider-convoy','Glider Convoy',64,96,'gliders',{},'A periodic array of Conway gliders: a reference control for translation and stepping.','lagoon'],
['life','acorn-ledger','Acorn Ledger',256,128,'acorn',{},'A seven-cell acorn seed after synchronous Conway evolution. Compare the fragments with the initial seed.','mono'],
['life','coral-rule','Coral Rule',180,96,'noise',{birthMask:8,survivalMask:496},'Explicit outer-totalistic rule B3/S45678, initialized with seeded binary noise. Compare rules at identical dimensions.','ember'],
['life','seeds-field','Seeds Field',160,96,'noise',{birthMask:4,survivalMask:0},'B2/S allows births with exactly two neighbours and no survival. All active cells die next tick; turnover sustains the field.','mineral'],
['gray-scott','lacuna-reef','Lacuna Reef',1800,128,'spots',{feed:.035,kill:.062},'A Gray–Scott reference plate with localized activator patches, feed 0.035 and removal 0.062.','lagoon'],
['barkley','split-horizon','Split Horizon',600,128,'spiral',{},'An activation front meets a pre-existing recovery half-plane, exposing curved propagation in excitable matter.','ember'],
['physarum','radial-memory','Radial Memory',700,128,'ring',{agentCount:1800,sensorDistance:10,deposit:.1,decay:.04,trailDiffusion:.65},'Trail-following agents begin on an inward-facing ring and rewrite their shared evaporating field.','lagoon'],
['physarum','eightfold-landing','Eightfold Landing',700,128,'spokes',{agentCount:1800,sensorDistance:8,sensorAngle:.8,turnAngle:.45,deposit:.07,decay:.05,trailDiffusion:.7},'Eight radial spokes initialize agents that sense and reinforce their own trail. Compare the surviving spatial bias with random release.','mineral']
];
const atlas=[];
for(let i=0;i<specs.length;i++){
const[family,id,name,steps,size,kind,parameters,description,palette]=specs[i];
const d=createExperiment(family,{id,name,steps,width:size,height:size,seed:1701+i,parameters,initialization:{kind,density:family==='life'?.25:.32},render:{palette,gain:family==='gray-scott'?2.4:family==='physarum'?1.8:1},description,tags:['reference',family],provenance:{origin:'manual-reference-control',campaign:'genesis-reference-controls',engineVersion:ENGINE_VERSION,noveltyClaim:'None: explicitly constructed control.'}});
const w=createWorld(d);w.step(steps-32);const previous=w.field.slice();w.step(32);const metrics=measureWorld(w,previous),classification=classifyMetrics(metrics);
atlas.push({...d,metrics,observation:{tick:steps,stateHash:w.hash(),activityInterval:32,classification,qualification:'observed',description:`Reference control measured at tick ${steps}; ${classification}.`}});
console.error(`${id}: ${classification}, components=${metrics.components}`);
}
await writeFile('atlas/reference-controls.json',JSON.stringify(atlas,null,2)+'\n');
