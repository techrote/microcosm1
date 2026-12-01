import {
  runCampaign
}
from '../discovery/index.mjs';
import {
  createWorld
}
from '../engine/index.mjs';
import {
  colorize
}
from '../render/color.mjs';
let busy=false,stop=false;
self.onmessage=async event=>{
  const message=event.data;
  if(message?.type==='stop'){
    stop=true;
    return;
  }
  if(message?.type!=='run'||busy)return;
  busy=true;
  stop=false;
  try{
    const config=message.config;
    if(!config||config.candidates>48||config.steps>1200||config.width>128||config.height>128||config.retain>8)throw new Error('Browser campaign exceeds the bounded laboratory limits.');
    const report=await runCampaign(config,{
      shouldStop:()=>stop,onProgress:p=>self.postMessage({
        type:'progress',completed:p.completed,total:p.total
      })
    });
    self.postMessage({
      type:'report',report
    });
    for(const definition of report.retained.slice(0,8)){
      if(stop)break;
      try{
        const world=createWorld(definition),target=Math.min(1200,definition.steps||config.steps);
        while(world.tick<target&&!stop){
          world.step(Math.min(8,target-world.tick));
          await new Promise(r=>setTimeout(r,0));
        }
        if(stop)break;
        const rgba=colorize(world,definition.render||{
        });
        self.postMessage({
          type:'preview',id:definition.id,width:world.width,height:world.height,rgba
        },[rgba.buffer]);
      }
      catch(error){
        self.postMessage({
          type:'preview-error',id:definition.id,error:error.message
        });
      }
    }
    self.postMessage({
      type:'complete',cancelled:stop||report.summary?.cancelled
    });
  }
  catch(error){
    self.postMessage({
      type:'error',error:error.message||String(error)
    });
  }
  finally{
    busy=false;
  }
};
