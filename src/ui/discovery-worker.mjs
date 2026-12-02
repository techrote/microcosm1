import { runQualityDiversity, archiveDefinitions, validateQualityDiversityCheckpoint } from '../discovery/quality-diversity.mjs';
import { runCampaign } from '../discovery/index.mjs';
import { createWorld } from '../engine/index.mjs';
import { colorize } from '../render/color.mjs';
import { balancedDefinitions, browserCampaignAllowed } from './archive-view.mjs';
let busy=false,stop=false,pendingPreviews=null,previewSerial=0;
async function previews(definitions){
  if(!Array.isArray(definitions)||definitions.length>8)throw new Error('At most eight previews may be requested.');
  const serial=++previewSerial;
  for(const definition of definitions){
    if(stop||serial!==previewSerial)break;
    try{
      if(definition.width>128||definition.height>128)throw new Error('Open this larger world in the laboratory to inspect it.');
      const world=createWorld(definition),target=Math.min(1200,definition.steps||0);
      while(world.tick<target&&!stop&&serial===previewSerial){world.step(Math.min(8,target-world.tick));await new Promise(r=>setTimeout(r,0));}
      if(stop||serial!==previewSerial)break;
      const rgba=colorize(world,definition.render||{});
      self.postMessage({type:'preview',id:definition.id,width:world.width,height:world.height,tick:world.tick,rgba},[rgba.buffer]);
    }catch(error){self.postMessage({type:'preview-error',id:definition.id,error:error.message});}
  }
}
async function drainPreviews(definitions){
  let request=definitions;
  do{pendingPreviews=null;await previews(request);request=pendingPreviews;}while(request&&!stop);
}
self.onmessage=async event=>{
  const message=event.data;
  if(message?.type==='stop'){stop=true;previewSerial++;return;}
  if(message?.type==='previews'){
    pendingPreviews=message.definitions;previewSerial++;
    if(busy)return;busy=true;stop=false;
    try{await drainPreviews(pendingPreviews);}catch(error){self.postMessage({type:'preview-error',error:error.message});}finally{busy=false;}
    return;
  }
  if(!['run','inspect'].includes(message?.type)||busy)return;
  busy=true;stop=false;
  try{
    const config=message.archive?.config||message.config;
    if(message.type==='run'&&!browserCampaignAllowed(config))throw new Error('Browser campaign exceeds the bounded laboratory limits. Import it for inspection and resume it with the headless tool.');
    const hooks={shouldStop:()=>stop,onProgress:p=>self.postMessage({type:'progress',completed:p.completed,total:p.total,pendingTick:p.pendingTick,archiveCells:p.archiveCells})};
    let report;
    if(message.type==='inspect'||message.archive||config.strategy==='map-elites'){
      const archive=message.type==='inspect'?validateQualityDiversityCheckpoint(message.archive):await runQualityDiversity(message.archive||{...config,objective:config.objective||'dynamic-structure'},hooks);
      report={config:archive.config,results:archive.results,retained:archiveDefinitions(archive),summary:{cancelled:archive.status!=='complete'},archive};
    }else report=await runCampaign(config,hooks);
    self.postMessage({type:'report',report});
    await drainPreviews(balancedDefinitions(report.retained).slice(0,8));
    self.postMessage({type:'complete',cancelled:report.summary?.cancelled});
  }catch(error){self.postMessage({type:'error',error:error.message||String(error)});}finally{busy=false;}
};
