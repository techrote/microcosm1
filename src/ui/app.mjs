import {
  ENGINE_VERSION,FAMILIES,createExperiment,validateExperiment,createWorld,restoreWorld,parseLifeRule,formatLifeRule
}
from '../engine/index.mjs';
import { createSession, restoreSession, replaySessionAsync } from '../engine/continuity.mjs';
import { measureRenaissance } from '../engine/renaissance-metrics.mjs';
import { archivePage, browserCampaignAllowed } from './archive-view.mjs';
import { descriptorAxes } from '../discovery/quality-diversity.mjs';
import { createStencilWorkshop } from './stencil-workshop.mjs';
import {
  PALETTES,colorize
}
from '../render/color.mjs';
import {
  measureWorld,mutateExperiment
}
from '../discovery/index.mjs';
import {
  shell
}
from './shell.mjs';
import {
  icon
}
from './icons.mjs';
import {
  clamp,esc,slug,number,csv,download,parseImport,screenToCell,nextFrame,readJsonFile
}
from './helpers.mjs';
import {
  lineChart,histogram,COLORS
}
from './charts.mjs';
document.getElementById('app').innerHTML=shell();
const $=id=>document.getElementById(id);
const state={
  world:null,session:null,atlas:[],playing:false,loading:false,failed:false,loadToken:0,skipWarm:false,dirty:false,tool:'paint',render:{
    palette:'lagoon',channel:'v',mode:'scalar',gain:1
  },rgba:null,metrics:null,previous:null,previousTick:null,trace:[],sampleEvery:32,nextSample:32,probes:[],checkpoints:[],pinned:null,zoom:1,panX:0,panY:0,needsRender:true,pointer:null,worker:null,campaign:null,discoveryRunning:false
};
const canvas=$('world-canvas'),ctx=canvas.getContext('2d',{
  alpha:false
});
let toastTimer,throughputAt=performance.now(),throughputTicks=0;
function toast(message,error=false){
  clearTimeout(toastTimer);
  $('toast').textContent=message;
  $('toast').classList.toggle('error',error);
  $('toast').hidden=false;
  toastTimer=setTimeout(()=>$('toast').hidden=true,error?8000:4000);
}
function safe(action){
  return (...args)=>{
    try{
      const result=action(...args);
      if(result?.catch)result.catch(reportError);
    }
    catch(error){
      reportError(error);
    }
  };
}
function reportError(error){
  console.error(error);
  toast(error.message||String(error),true);
}
function haltSimulation(error){
  state.failed=true;
  state.needsRender=false;
  setPlaying(false);
  $('play-toggle').disabled=true;
  $('step-world').disabled=true;
  $('health-status').textContent='Halted · restart or restore a checkpoint';
  return new Error((error.message||String(error))+' Restart from seed or restore a checkpoint before continuing.',{cause:error});
}
function advanceWorld(world,count){
  try{
    if(world===state.world&&state.session){
      const beforeTick=world.tick;
      try{state.session.step(count);}finally{
        const advanced=world.tick-beforeTick;
        if(advanced>0&&state.pinned?.sync&&!state.loading){try{state.pinned.session.step(advanced);}catch(error){state.pinned.sync=false;$('comparison-sync').checked=false;toast('Reference stopped: '+error.message,true);}}
      }
    }else world.step(count);
  }catch(error){
    if(world!==state.world)throw error;
    if(error.recovered){setPlaying(false);state.needsRender=true;$('health-status').textContent='Recovered last valid state · edit rules or resume';throw error;}
    throw haltSimulation(error);
  }
}
function setPlaying(value){
  state.playing=!!value&&!state.failed;
  $('play-toggle').innerHTML=icon(state.playing?'pause':'play');
  $('play-toggle').setAttribute('aria-label',state.playing?'Pause simulation':'Play simulation');
  $('run-state').textContent=state.failed?'HALTED':state.loading?'PREPARING':state.playing?'EVOLVING':'PAUSED';
  $('run-dot').classList.toggle('paused',!state.playing);
}
function setEditing(enabled){
  document.querySelectorAll('#parameter-controls input').forEach(input=>input.disabled=!enabled);
  $('mutate-world').disabled=!enabled;
  $('restore-parameters').disabled=!enabled;
}
function markDirty(){
  updateSessionReadout();
  state.dirty=true;
  $('world-modified').hidden=false;
  $('world-hash').textContent='';
}
function currentDefinition(){
  if(!state.world)throw new Error('No world is loaded.');
  const def=structuredClone(state.world.definition);
  def.name=$('experiment-name').value.trim()||def.name;
  def.parameters={
    ...state.world.parameters
  };
  def.render={
    ...state.render
  };
  def.steps=0;
  def.provenance={
    ...def.provenance,parentSpecimen:state.world.definition.id,editedAtTick:state.world.tick,exportedFrom:'MICROCOSM laboratory',exportKind:'definition',note:'Fresh seeded experiment. Painted state is only retained in checkpoints.'
  };
  return validateExperiment(def);
}
function currentSnapshot(){
  const snapshot=state.world.snapshot();
  snapshot.definition.name=$('experiment-name').value.trim()||snapshot.definition.name;
  snapshot.definition.render={
    ...state.render
  };
  return snapshot;
}
// Validate the candidate before replacing current state: failed imports preserve the world.
async function loadWorld(definition,{
  warm=true,checkpoint=null,play=true
}
={
}){
  const session=checkpoint?.kind==='session'?restoreSession(checkpoint):createSession(checkpoint?restoreWorld(checkpoint):createWorld(validateExperiment(definition)));
  const candidate=session.world;
  if(state.replayJob)state.replayJob.stop=true;
  const token=++state.loadToken;
  state.world=candidate;
  state.session=session;
  if(state.pinned){state.pinned.sync=false;$('comparison-sync').checked=false;}
  state.failed=false;
  $('play-toggle').disabled=false;
  $('step-world').disabled=false;
  state.loading=true;
  state.skipWarm=false;
  state.dirty=!!checkpoint;
  state.previous=null;
  state.previousTick=null;
  state.trace=[];
  state.metrics=null;
  state.probes=[];
  state.nextSample=candidate.tick+state.sampleEvery;
  state.zoom=1;
  state.panX=0;
  state.panY=0;
  state.rgba=null;
  stencilWorkshop.worldChanged();
  const meta=FAMILIES[candidate.definition.family],render=candidate.definition.render||{
  };
  state.render={
    palette:PALETTES[render.palette]?render.palette:'lagoon',channel:meta.channels.includes(render.channel)?render.channel:meta.defaultChannel,mode:['scalar','gradient','contour','composite'].includes(render.mode)?render.mode:'scalar',gain:clamp(render.gain||1,.1,20),channels:render.channels||defaultComposite(candidate)
  };
  setPlaying(false);
  describeWorld();
  buildParameters();
  setEditing(false);
  fitCanvas();
  draw();
  sample('initial');
  const target=warm&&!checkpoint?Math.min(20000,Math.max(0,Number(candidate.definition.steps)||0)):candidate.tick;
  $('loading-overlay').hidden=target<=candidate.tick;
  $('loading-title').textContent='Reproducing '+candidate.definition.name;
  $('loading-progress').max=Math.max(1,target);
  $('loading-progress').value=candidate.tick;
  try{
    while(candidate.tick<target&&token===state.loadToken&&!state.skipWarm){
      const began=performance.now();
      do{
        advanceWorld(candidate,1);
        if(candidate.tick>=state.nextSample){
          sample('interval');
          state.nextSample=candidate.tick+state.sampleEvery;
        }
      }
      while(candidate.tick<target&&performance.now()-began<12);
      $('loading-progress').value=candidate.tick;
      $('loading-detail').textContent=`Tick ${candidate.tick.toLocaleString()} of ${target.toLocaleString()} · identical rules, recorded seed`;
      state.needsRender=true;
      draw();
      await nextFrame();
    }
  }
  catch(error){
    if(token===state.loadToken){
      state.loading=false;
      $('loading-overlay').hidden=true;
      setEditing(true);
      setPlaying(false);
      if(!state.failed&&!error.recovered)error=haltSimulation(error);
    }
    throw error;
  }
  if(token!==state.loadToken)return;
  state.loading=false;
  $('loading-overlay').hidden=true;
  if(!checkpoint)state.session.rebaseHistory();
  setEditing(true);
  state.nextSample=candidate.tick+state.sampleEvery;
  sample('observation');
  setPlaying(play);
  state.needsRender=true;
  draw();
  updateAtlasSelection();
}
function describeWorld(){
  const w=state.world,d=w.definition,m=FAMILIES[d.family];
  $('world-name').textContent=d.name;
  $('world-description').textContent=d.description||m.description;
  $('family-label').textContent=m.name.toUpperCase();
  $('specimen-code').textContent='SPECIMEN '+(d.id||'CUSTOM').slice(0,22).toUpperCase();
  $('model-name').textContent=m.name;
  $('model-description').textContent=m.description;
  $('dimensions-label').textContent=`${w.width} × ${w.height}`;
  $('boundary-label').textContent=d.boundary==='wrap'?'TOROIDAL BOUNDARY':'REFLECTING BOUNDARY';
  $('seed-label').textContent='SEED '+d.seed;
  $('engine-label').textContent='CPU / '+(d.numerics?.convolution||'direct reference')+' / '+ENGINE_VERSION;
  $('experiment-name').value=d.name;
  $('world-modified').hidden=!state.dirty;
  $('health-status').textContent=d.numerics?'FFT64 alternative · recorded numerical implementation':'Deterministic direct reference engine';
  $('world-hash').textContent='';
  $('channel-select').replaceChildren(...m.channels.map(c=>new Option(c,c)));
  $('paint-channel').replaceChildren(...m.channels.filter(c=>c!=='potential'&&!m.derivedChannels?.includes(c)).map(c=>new Option(c,c)));
  $('paint-channel').value=m.defaultChannel;
  for(let i=0;i<3;i++){const select=$('composite-'+i);select.replaceChildren(...m.channels.map(c=>new Option(c,c)));select.value=state.render.channels[i]||m.channels[0];}
  $('composite-controls').hidden=state.render.mode!=='composite';
  $('agent-overlay').disabled=!w.agents;
  $('guarded-stepping').checked=state.session.guarded;
  updateSessionReadout();
  $('palette-select').value=state.render.palette;
  $('channel-select').value=state.render.channel;
  $('mapping-select').value=state.render.mode;
  $('gain-range').value=state.render.gain;
  $('gain-value').textContent=number(state.render.gain,1);
  $('smooth-display').checked=!['life','cyclic'].includes(d.family);
  canvas.style.imageRendering=$('smooth-display').checked?'auto':'pixelated';
  const provenance=[['Engine',ENGINE_VERSION],['Seed',d.seed],['Family',d.family],['Domain',`${w.width} × ${w.height}`],['Initialization',d.initialization?.kind||'default'],['Observation tick',d.steps||0]];
  $('provenance-details').innerHTML=provenance.map(([k,v])=>`<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
  $('provenance-json').textContent=JSON.stringify(d.provenance||{
  },null,2).slice(0,30000);
  updateLegend();
  updateProbes();
}
function buildParameters(){
  const boundWorld=state.world,meta=FAMILIES[state.world.definition.family],root=$('parameter-controls');
  root.replaceChildren();
  if(state.world.definition.family==='life'){
    const label=document.createElement('label');
    label.className='stacked-field';
    label.innerHTML='<span>Birth / survival rule</span><input id="life-rule" aria-label="Life birth survival rule" placeholder="B3/S23">';
    root.append(label);
    $('life-rule').value=formatLifeRule(state.world.parameters);
    $('life-rule').addEventListener('change',safe(()=>{
      if(state.world!==boundWorld||state.loading)return;
      const values=parseLifeRule($('life-rule').value);
      for(const [key,value] of Object.entries(values))state.session.setParameter(key,value);
      markDirty();
      for(const key of ['birthMask','survivalMask']){
        $('param-'+key).value=state.world.parameters[key];
        $('value-'+key).value=state.world.parameters[key];
      }
      $('life-rule').value=formatLifeRule(state.world.parameters);
    }));
  }
  for(const [key,p] of Object.entries(meta.parameters)){
    const div=document.createElement('div');
    div.className='parameter-control';
    const value=state.world.parameters[key];
    div.innerHTML=`<div class="parameter-header"><label for="param-${key}">${esc(p.label)}</label><input id="value-${key}" type="number" aria-label="${esc(p.label)} exact value" min="${p.min}" max="${p.max}" step="${p.step}" value="${value}"></div><input id="param-${key}" type="range" min="${p.min}" max="${p.max}" step="${p.step}" value="${value}"><div class="parameter-range"><span>${p.min}</span><span>${p.max}</span></div>`;
    root.append(div);
    const range=$('param-'+key),input=$('value-'+key);
    const change=source=>safe(()=>{
      if(state.world!==boundWorld||state.loading)return;
      const v=Number(source.value);
      if(!Number.isFinite(v)||v<p.min||v>p.max)throw new Error(`${p.label} must be between ${p.min} and ${p.max}.`);
      state.session.setParameter(key,v);
      if(key==='states')stencilWorkshop.refresh();
      range.value=state.world.parameters[key];
      input.value=state.world.parameters[key];
      markDirty();
      state.needsRender=true;
    });
    range.addEventListener('input',change(range));
    input.addEventListener('change',change(input));
  }
}
function updateLegend(){
  const c=document.createElement('canvas');
  c.width=100;
  c.height=1;
  const fake={
    width:100,height:1,field:Float32Array.from({
      length:100
    },(_,i)=>i/99)
  };
  const colors=colorize(fake,{
    palette:state.render.palette,gain:state.render.gain
  });
  c.getContext('2d').putImageData(new ImageData(colors,100,1),0,0);
  $('color-legend').style.background=`url(${c.toDataURL()}) center / 100% 100%`;
  if(state.render.mode==='composite'){$('channel-label').textContent='RGB '+state.render.channels.join(' / ');return;}
  $('channel-label').textContent=`${state.render.mode==='scalar'?'FIELD':state.render.mode.toUpperCase()} ${state.render.channel.toUpperCase()}`;
}
function fitCanvas(){
  if(!state.world)return;
  const stage=$('scope-stage'),w=state.world.width,h=state.world.height;
  const scale=Math.min((stage.clientWidth-78)/w,(stage.clientHeight-92)/h)*state.zoom;
  canvas.style.width=Math.max(1,w*scale)+'px';
  canvas.style.height=Math.max(1,h*scale)+'px';
  canvas.style.left=`calc(50% + ${state.panX}px)`;
  canvas.style.top=`calc(50% + ${state.panY}px)`;
  $('zoom-label').textContent=number(state.zoom,1)+'×';
  drawOverlays();
}
function draw(){
  if(!state.world)return;
  const w=state.world;
  if(canvas.width!==w.width||canvas.height!==w.height){
    canvas.width=w.width;
    canvas.height=w.height;
    state.rgba=null;
  }
  if(state.needsRender||state.loading){
    state.rgba=colorize(w,state.render,state.rgba);
    ctx.putImageData(new ImageData(state.rgba,w.width,w.height),0,0);
    state.needsRender=false;
  }
  $('tick-counter').textContent=String(w.tick).padStart(6,'0');
  $('model-time-label').textContent='t '+number(state.session.elapsedTime,2)+(state.session.timeFromSeed?'':' since checkpoint');
  drawOverlays();
}
function drawOverlays(){
  if(!state.world)return;
  const overlay=$('overlay-canvas'),stage=$('scope-stage').getBoundingClientRect(),r=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);
  if(overlay.width!==Math.round(stage.width*dpr)||overlay.height!==Math.round(stage.height*dpr)){
    overlay.width=Math.round(stage.width*dpr);
    overlay.height=Math.round(stage.height*dpr);
  }
  const c=overlay.getContext('2d');
  c.setTransform(dpr,0,0,dpr,0,0);
  c.clearRect(0,0,stage.width,stage.height);
  if($('agent-overlay').checked&&state.world.agents){
    const a=state.world.agents,stride=Math.max(1,Math.ceil(a.x.length/1200));c.strokeStyle='#fff2cfbb';c.lineWidth=.8;
    for(let i=0;i<a.x.length;i+=stride){const x=r.left-stage.left+a.x[i]/state.world.width*r.width,y=r.top-stage.top+a.y[i]/state.world.height*r.height;
      c.beginPath();c.moveTo(x,y);c.lineTo(x+Math.cos(a.angle[i])*4,y+Math.sin(a.angle[i])*4);c.stroke();}
  }
  state.probes.forEach((p,i)=>{
    const x=r.left-stage.left+(p.x+.5)/state.world.width*r.width,y=r.top-stage.top+(p.y+.5)/state.world.height*r.height;
    c.strokeStyle=COLORS[i];
    c.fillStyle=COLORS[i];
    c.lineWidth=1;
    c.beginPath();
    c.arc(x,y,6,0,Math.PI*2);
    c.moveTo(x-10,y);
    c.lineTo(x-3,y);
    c.moveTo(x+3,y);
    c.lineTo(x+10,y);
    c.moveTo(x,y-10);
    c.lineTo(x,y-3);
    c.moveTo(x,y+3);
    c.lineTo(x,y+10);
    c.stroke();
    c.font='9px monospace';
    c.fillText('P'+(i+1),x+10,y-9);
  });
  stencilWorkshop.drawOverlay(c,r,stage);
}
// Manual steps and interventions have different lags from the regular 32-tick sample.
function sample(reason='interval'){
  if(!state.world)return;
  const w=state.world;
  if(reason==='observation'&&state.previousTick===w.tick)return;
  const activityInterval=state.previousTick===null?0:w.tick-state.previousTick,m={...measureWorld(w,state.previous),...measureRenaissance(w)};
  state.previous=new Float32Array(w.field);
  state.previousTick=w.tick;
  state.metrics=m;
  const row={
    tick:w.tick,modelTime:state.session.elapsedTime,reason,activityInterval,...m
  };
  state.probes.forEach((p,i)=>{
    const v=w.fields[state.render.channel]?.[p.y*w.width+p.x]??0;
    p.values.push(v);
    if(p.values.length>160)p.values.shift();
    row['probe'+(i+1)]=v;
  });
  state.trace.push(row);
  if(state.trace.length>4096)state.trace.shift();
  $('metric-occupancy').textContent=number(m.occupancy*100,1)+'%';
  $('metric-entropy').textContent=number(m.entropy,2);
  $('metric-activity').textContent=number(m.activity,4);
  $('sample-count').textContent=state.trace.length+' samples';
  lineChart($('activity-chart'),[{
    values:state.trace.map(t=>t.activity)
  }],{
    fill:true
  });
  const names={
    ...Object.fromEntries(Object.keys(measureRenaissance(w)).map(k=>[k,k.replace(/([A-Z])/g,' $1')])),
    mean:'Mean field',variance:'Variance',occupancy:'Occupancy',entropy:'Entropy',activity:'Activity',edgeDensity:'Edge density',components:'Components',bounded:'Bounded',finite:'Finite'
  };
  $('metrics-table').innerHTML=Object.entries(names).filter(([k])=>k in m).map(([k,v])=>`<div class="metric-row"><span>${v}</span><strong>${k==='components'?m[k]:k==='bounded'||k==='finite'?(m[k]?'yes':'no'):number(m[k],4)}</strong></div>`).join('');
  updateProbes();
  if(!$('panel-observe').hidden)histogram($('histogram-chart'),w.fields[state.render.channel]||w.field);
  if(state.pinned)updateComparison();
}
function updateProbes(){
  if(!state.probes.length){
    $('probe-list').innerHTML='<p class="control-note">Choose Probe, then click the world. Up to four probes follow the selected channel.</p>';
  }
  else{
    $('probe-list').innerHTML=state.probes.map((p,i)=>`<div class="probe-item"><span class="probe-name"><i class="probe-swatch" style="background:${COLORS[i]}"></i>P${i+1}</span><span>${p.x}, ${p.y}</span><strong>${number(p.values.at(-1),4)}</strong></div>`).join('');
  }
  if(!$('panel-observe').hidden)lineChart($('probe-chart'),state.probes.map((p,i)=>({
    values:p.values,color:COLORS[i]
  })),{
    max:Math.max(1,...state.probes.flatMap(p=>p.values)),labels:true
  });
  drawOverlays();
}
// Frame pacing chooses whole numerical ticks and never changes the model dt.
function frame(now){
  try{
    if(state.world&&state.playing&&!state.loading&&!document.hidden){
      const start=performance.now(),limit=Number($('speed-select').value);
      for(let i=0;i<limit;i++){
        advanceWorld(state.world,1);
        throughputTicks++;
        if(state.world.tick>=state.nextSample){
          sample();
          state.nextSample=state.world.tick+state.sampleEvery;
        }
        if(performance.now()-start>13)break;
      }
      state.needsRender=true;
    }
    draw();
    if(now-throughputAt>1000){
      $('throughput').textContent=number(throughputTicks*1000/(now-throughputAt),0)+' ticks/s';
      throughputTicks=0;
      throughputAt=now;
    }
  }
  catch(error){
    reportError(error.recovered||state.failed?error:haltSimulation(error));
  }
  requestAnimationFrame(frame);
}
function renderAtlas(){
  const query=$('atlas-search').value.trim().toLowerCase(),family=$('atlas-family').value;
  const matches=state.atlas.filter(d=>(family==='all'||d.family===family)&&[d.name,d.description,...(d.tags||[])].join(' ').toLowerCase().includes(query));
  $('atlas-count').textContent=state.atlas.length;
  const root=$('atlas-list');
  root.replaceChildren();
  for(const [familyId,meta]of Object.entries(FAMILIES)){
    const group=matches.filter(d=>d.family===familyId);
    if(!group.length)continue;
    const title=document.createElement('p');
    title.className='atlas-group-heading';
    title.textContent=meta.name+' / '+group.length;
    root.append(title);
    for(const d of group){
      const card=document.createElement('button');
      card.className='atlas-card';
      card.dataset.id=d.id;
      card.setAttribute('aria-label',`Load ${d.name}, ${meta.name}`);
      const thumbnail=globalThis.__MICROCOSM_OFFLINE__?.thumbnails?.[d.id]||`atlas/thumbnails/${encodeURIComponent(d.id)}.png`;
      card.innerHTML=`<img src="${esc(thumbnail)}" alt="" loading="lazy"><span class="atlas-card-copy"><span class="atlas-card-name">${esc(d.name)}</span><span class="atlas-card-meta">${d.width} × ${d.height} · ${Number(d.steps||0).toLocaleString()} ticks</span><span class="atlas-card-tag">${esc((d.tags||[]).slice(0,2).join(' / '))}</span></span>`;
      card.querySelector('img').addEventListener('error',event=>{
        const fallback=document.createElement('span');
        fallback.className='atlas-thumbnail-fallback';
        fallback.textContent=familyId.slice(0,2).toUpperCase();
        event.target.replaceWith(fallback);
      },{
        once:true
      });
      card.addEventListener('click',safe(()=>loadWorld(d)));
      root.append(card);
    }
  }
  if(!matches.length)root.innerHTML='<p class="empty-state">No specimens match. Try another family or a shorter search.</p>';
  updateAtlasSelection();
}
function updateAtlasSelection(){
  document.querySelectorAll('.atlas-card').forEach(card=>{
    const selected=card.dataset.id===state.world?.definition.id;
    card.classList.toggle('active',selected);
    card.setAttribute('aria-pressed',String(selected));
  });
}
function showPanel(panel){
  document.querySelectorAll('[data-panel]').forEach(tab=>{
    const selected=tab.dataset.panel===panel;
    tab.classList.toggle('active',selected);
    tab.setAttribute('aria-selected',String(selected));
    tab.tabIndex=selected?0:-1;
  });
  for(const id of ['controls','observe','record'])$('panel-'+id).hidden=id!==panel;
  if(panel==='observe'&&state.world){
    updateProbes();
    histogram($('histogram-chart'),state.world.fields[state.render.channel]||state.world.field);
  }
}
function setTool(tool){
  stencilWorkshop.pointerUp();
  state.tool=tool;
  document.querySelectorAll('[data-tool]').forEach(button=>{
    button.classList.toggle('active',button.dataset.tool===tool);
    button.setAttribute('aria-pressed',String(button.dataset.tool===tool));
  });
  $('scope-stage').style.cursor=tool==='pan'?'grab':'crosshair';
  $('brush-cursor').hidden=true;
}
function pointerPosition(event){
  return screenToCell(event.clientX,event.clientY,canvas.getBoundingClientRect(),state.world.width,state.world.height);
}
function paintPoint(point){
  if(!point.inside)return;
  const w=state.world,r=Number($('brush-radius').value),value=state.tool==='erase'?0:clamp(Number($('paint-value').value)||0,0,1);
  const previous=state.pointer?.last;
  const count=previous?Math.min(64,Math.max(1,Math.ceil(Math.hypot(point.x-previous.x,point.y-previous.y)/Math.max(1,r/2)))):1;
  const points=[];
  for(let i=1;i<=count;i++){
    const x=previous?previous.x+(point.x-previous.x)*i/count:point.x,y=previous?previous.y+(point.y-previous.y)*i/count:point.y;
    points.push({x,y});
  }
  state.session.paintStroke(points,r,value,$('paint-channel').value);
  if(state.pointer)state.pointer.last=point;
  markDirty();
  state.needsRender=true;
}
function updateCursor(event){
  if(!state.world)return;
  const p=pointerPosition(event),stage=$('scope-stage').getBoundingClientRect();
  $('pointer-position').textContent=p.inside?`x ${Math.floor(p.x)} / y ${Math.floor(p.y)}`:'x — / y —';
  const cursor=$('brush-cursor');
  cursor.hidden=!p.inside||!['paint','erase'].includes(state.tool)||state.loading;
  if(!cursor.hidden){
    const size=Number($('brush-radius').value)*2/state.world.width*canvas.getBoundingClientRect().width;
    cursor.style.width=size+'px';
    cursor.style.height=size+'px';
    cursor.style.left=(event.clientX-stage.left)+'px';
    cursor.style.top=(event.clientY-stage.top)+'px';
    cursor.style.borderStyle=state.tool==='erase'?'dashed':'solid';
  }
}
function addProbe(point){
  if(!point.inside)return;
  const p={
    x:clamp(Math.floor(point.x),0,state.world.width-1),y:clamp(Math.floor(point.y),0,state.world.height-1),values:[]
  };
  p.values.push(state.world.fields[state.render.channel][p.y*state.world.width+p.x]);
  if(state.probes.length===4)state.probes.shift();
  state.probes.push(p);
  showPanel('observe');
  updateProbes();
  toast(`Probe P${state.probes.length} at ${p.x}, ${p.y}`);
}
function updateComparison(){
  if(!state.pinned||!state.metrics)return;
  if(state.pinned.sync){
    const reference=state.pinned.session.world;
    state.pinned.metrics=measureWorld(reference);
    const c=$('comparison-canvas');c.width=reference.width;c.height=reference.height;
    c.getContext('2d').putImageData(new ImageData(colorize(reference,state.pinned.render),c.width,c.height),0,0);
    $('comparison-label').textContent=`Reference tick ${reference.tick} · model time ${number(state.pinned.session.elapsedTime,3)} · synchronized continuation`;
  }
  const reference=state.pinned.session.world,channel=state.render.channel,a=state.world.fields[channel],b=reference.fields[channel];
  const comparable=state.world.definition.family===reference.definition.family&&state.world.width===reference.width&&state.world.height===reference.height&&a&&b;
  let delta=0;if(comparable){for(let i=0;i<a.length;i++)delta+=Math.abs(a[i]-b[i]);delta/=a.length;}
  $('comparison-delta').textContent=comparable?`Mean absolute ${channel} difference ${number(delta,6)}`:'Field difference requires matching family and grid dimensions';
  const keys=['occupancy','entropy','activity','edgeDensity','components'];
  $('comparison-metrics').innerHTML='<table class="comparison-table"><thead><tr><th>Descriptor</th><th>Reference</th><th>Current</th></tr></thead><tbody>'+keys.map(k=>`<tr><td>${esc(k)}</td><td>${number(state.pinned.metrics[k],k==='components'?0:3)}</td><td>${number(state.metrics[k],k==='components'?0:3)}</td></tr>`).join('')+'</tbody></table>';
}
function pinWorld(){
  const document=state.session.document(),snapshot=currentSnapshot();
  document.checkpoint.definition=snapshot.definition;
  state.pinned={
    snapshot,session:restoreSession(document),sync:false,render:{...state.render},metrics:{
      ...state.metrics
    },name:$('experiment-name').value,tick:state.world.tick
  };
  $('comparison-panel').hidden=false;
  $('comparison-sync').checked=false;
  const c=$('comparison-canvas');
  c.width=state.world.width;
  c.height=state.world.height;
  c.getContext('2d').putImageData(new ImageData(colorize(state.world,state.render),c.width,c.height),0,0);
  $('comparison-label').textContent=`${state.pinned.name} · tick ${state.pinned.tick.toLocaleString()} · model time ${number(state.pinned.session.elapsedTime,3)} · fixed reference`;
  updateComparison();
  toast('Reference state pinned. It stays fixed while your world evolves.');
}
function captureCheckpoint(){
  const snapshot=JSON.stringify(state.session.document());
  const item={
    data:snapshot,name:$('experiment-name').value,tick:state.world.tick
  };
  state.checkpoints.unshift(item);
  let bytes=0;
  state.checkpoints=state.checkpoints.filter((c,i)=>{
    bytes+=c.data.length;
    return i<6&&bytes<32*1024*1024;
  });
  if(!state.checkpoints.includes(item))throw new Error('This checkpoint exceeds the session memory budget; export it instead.');
  renderCheckpoints();
  toast('Checkpoint captured at tick '+item.tick.toLocaleString());
}
function renderCheckpoints(){
  $('checkpoint-list').replaceChildren(...state.checkpoints.map((cp,i)=>{
    const row=document.createElement('div');
    row.className='checkpoint-row';
    const button=document.createElement('button');
    button.className='button quiet small';
    button.innerHTML=`<span>↶ ${String(cp.tick).padStart(6,'0')}</span><small>${esc(cp.name.slice(0,22))}</small>`;
    button.setAttribute('aria-label',`Restore checkpoint ${i+1} at tick ${cp.tick}`);
    button.addEventListener('click',safe(()=>loadWorld(null,{
      checkpoint:JSON.parse(cp.data),play:false
    })));
    row.append(button);
    return row;
  }));
}
function discoveryDone(){
  state.discoveryRunning=false;
  $('run-discovery').disabled=false;
  $('stop-discovery').hidden=true;
  $('stop-discovery').disabled=false;
  document.querySelectorAll('#discovery-form select,#discovery-form input').forEach(el=>el.disabled=false);
  $('discovery-objective').disabled=$('discovery-strategy').value!=='map-elites';
}
function renderDiscoveryReport(report){
  $('discovery-settings').open=false;
  const families=[...new Set(report.retained.map(d=>d.family))].sort(),select=$('archive-family'),previous=select.value;
  select.replaceChildren(new Option('All families · balanced view','all'),...families.map(f=>new Option(FAMILIES[f].name,f)));
  select.value=families.includes(previous)?previous:'all';
  const page=archivePage(report.retained,{family:select.value,page:state.archivePage||0,selected:state.archiveSelected||null});
  state.archivePage=page.page;state.archiveVisible=page.definitions;
  const retained=page.definitions,results=report.results||[];
  $('archive-controls').hidden=!report.retained.length;$('archive-previous').disabled=page.page===0;$('archive-next').disabled=page.page+1>=page.pages;
  $('archive-page').textContent=`${page.total} retained · page ${page.page+1} / ${page.pages}`;
  $('archive-clear-selection').hidden=!state.archiveSelected;
  renderArchiveMap(report,select.value);
  const root=$('discovery-results');
  root.replaceChildren();
  const summary=document.createElement('div');
  summary.className='discovery-summary';
  summary.textContent=`${results.length} candidates evaluated · ${report.retained.length} retained · ${results.filter(r=>r.status==='failed'||r.error).length} failed · ${report.summary?.cancelled?'stopped early':'complete'}. Quality is ranked within each family. Previews run up to 1,200 ticks.`;
  root.append(summary);
  for(const def of retained){
    const card=document.createElement('article');
    card.className='discovery-card';
    card.innerHTML=`<canvas width="${def.width}" height="${def.height}" aria-label="Reproducible preview of ${esc(def.name)}"></canvas><div class="discovery-card-body"><h3>${esc(def.name)}</h3><p>${esc(FAMILIES[def.family].name)} · seed ${def.seed}</p><p>${esc((typeof def.observation==='string'?def.observation:def.observation?.classification||def.observation?.summary)||def.tags?.join(' / ')||'Measured candidate').slice(0,160)}</p><div class="discovery-card-metrics"><span>occ ${number((def.metrics?.occupancy||0)*100,1)}%</span><span>H ${number(def.metrics?.entropy,2)}</span></div><button class="button quiet small">Inspect this world ${icon('arrow')}</button></div>`;
    card.querySelector('canvas').dataset.previewId=def.id;
    card.querySelector('button').addEventListener('click',safe(()=>{
      $('discovery-dialog').close();
      return loadWorld(def);
    }));
    const mutate=document.createElement('button');mutate.className='button quiet small';mutate.textContent='Mutate & compare';
    mutate.addEventListener('click',safe(async()=>{
      const seed=crypto.getRandomValues(new Uint32Array(1))[0],variant=mutateExperiment(def,seed,.12);
      $('discovery-dialog').close();await loadWorld(def,{warm:false,play:false});pinWorld();
      await loadWorld(variant,{warm:false,play:false});state.pinned.sync=true;$('comparison-sync').checked=true;updateComparison();
      toast('Parent and seeded mutation begin at tick zero. Run to compare; export the definition to retain its lineage.');
    }));
    card.querySelector('.discovery-card-body').append(mutate);
    root.append(card);
  }
  if(!retained.length){
    const note=document.createElement('p');
    note.className='empty-state';
    note.textContent='No candidates retained. This is a negative result. Try a different family, seed, or longer observation window.';
    root.append(note);
  }
}
function renderArchiveMap(report,family){
  const archive=report.archive,box=$('archive-map-box');box.hidden=!archive||family==='all';if(box.hidden)return;
  const bins=archive.config.bins,canvas=$('archive-map'),ctx=canvas.getContext('2d'),cw=canvas.width/bins,ch=canvas.height/bins;
  ctx.fillStyle='#0a1510';ctx.fillRect(0,0,canvas.width,canvas.height);state.archiveMapCells={};const axes=descriptorAxes(family,archive.config.objective);
  for(const[cell,index]of Object.entries(archive.archive)){
    const[prefix,x,y]=cell.split(':');if(prefix!==family)continue;const result=archive.results[index];state.archiveMapCells[`${x}:${y}`]=result.id;
    ctx.fillStyle=`hsl(${100+result.quality*50} 35% ${25+result.quality*45}%)`;ctx.fillRect(Number(x)*cw+1,(bins-1-Number(y))*ch+1,cw-2,ch-2);
    if(result.id===state.archiveSelected){ctx.strokeStyle='#fff1bd';ctx.lineWidth=2;ctx.strokeRect(Number(x)*cw+1,(bins-1-Number(y))*ch+1,cw-2,ch-2);}
  }
  $('archive-axes').textContent=`${axes[0]||'Descriptor 1'} → · ${axes[1]||'Descriptor 2'} ↑ · ${bins} × ${bins} bins · click an occupied cell`;
}
function refreshArchiveView(){if(!state.campaign)return;renderDiscoveryReport(state.campaign);state.worker?.postMessage({type:'previews',definitions:state.archiveVisible});}
// An independent worker shares the engine and search modules without mutating the observed world.
function startDiscovery(event,archive=null,inspect=false){
  event?.preventDefault();
  if(state.discoveryRunning)return;
  if(!('Worker'in window))throw new Error('This browser cannot run module workers. Use the headless discovery command instead.');
  state.worker?.terminate();
  const workerURL=globalThis.__MICROCOSM_OFFLINE__?.workerURL||new URL('./discovery-worker.mjs',import.meta.url);
  state.worker=new Worker(workerURL,{
    type:globalThis.__MICROCOSM_OFFLINE__?.workerType||'module'
  });
  const family=$('discovery-family').value,size=Number($('discovery-size').value),seed=Number($('discovery-seed').value);
  const config={
    id:`browser-${seed}`,seed,sampleEvery:Math.max(1,Math.floor(Number($('discovery-steps').value)/12)),objective:$('discovery-objective').value,challengeSteps:$('discovery-objective').value==='perturbation-resilience'?80:0,families:family==='all'?Object.keys(FAMILIES):[family],strategy:$('discovery-strategy').value,candidates:Number($('discovery-candidates').value),steps:Number($('discovery-steps').value),width:size,height:size,retain:6
  };
  state.discoveryRunning=true;
  state.archivePage=0;state.archiveSelected=null;
  $('archive-family').value='all';
  $('run-discovery').disabled=true;
  $('export-campaign').disabled=true;
  $('stop-discovery').hidden=false;
  $('discovery-progress').max=archive?.config.candidates??config.candidates;
  $('discovery-progress').value=archive?.nextIndex??0;
  $('discovery-status').textContent=inspect?'Validating saved archive…':'Searching 0 / '+config.candidates+' candidates';
  $('discovery-results').innerHTML='<div class="discovery-empty"><span class="loading-orbit"></span><h3>Exploring possible worlds.</h3><p>Each candidate runs from a recorded seed. The worker will retain a diverse set of measured outcomes.</p></div>';
  document.querySelectorAll('#discovery-form select,#discovery-form input').forEach(el=>el.disabled=true);
  state.worker.onmessage=safe(event=>{
    const data=event.data;
    if(data.type==='progress'){
      $('discovery-progress').max=data.total;
      $('discovery-progress').value=data.completed;
      $('discovery-status').textContent=`Searching ${data.completed} / ${data.total} candidates · candidate tick ${data.pendingTick??0}`;
      $('discovery-progress').dataset.pendingTick=String(data.pendingTick??0);
    }
    else if(data.type==='report'){
      state.campaign=data.report;
      $('discovery-progress').max=data.report.archive?.config.candidates??data.report.config?.candidates??config.candidates;
      $('discovery-progress').value=data.report.results?.length??0;
      $('export-campaign').disabled=false;
      $('resume-discovery').hidden=!data.report.archive||data.report.archive.status==='complete'||!browserCampaignAllowed(data.report.archive.config);
      renderDiscoveryReport(data.report);
      $('discovery-status').textContent='Rendering retained candidates…';
    }
    else if(data.type==='preview'){
      const c=[...document.querySelectorAll('[data-preview-id]')].find(el=>el.dataset.previewId===data.id);
      if(c){
        c.width=data.width;
        c.height=data.height;
        c.getContext('2d').putImageData(new ImageData(data.rgba,data.width,data.height),0,0);
      }
    }
    else if(data.type==='error'){
      discoveryDone();
      $('discovery-status').textContent='Campaign failed: '+data.error;
      if(state.campaign){renderDiscoveryReport(state.campaign);$('export-campaign').disabled=false;}
      toast(data.error,true);
    }
    else if(data.type==='preview-error'){
      console.warn('Preview failed:',data.error);
    }
    else if(data.type==='complete'){
      discoveryDone();
      $('discovery-status').textContent=inspect?'Archive loaded. Inspect, mutate and compare retained worlds.':data.cancelled?'Campaign stopped. Partial report retained.':'Campaign complete. Inspect a retained world.';
      if(state.campaign?.archive&&state.campaign.archive.status!=='complete'&&!browserCampaignAllowed(state.campaign.archive.config))$('discovery-status').textContent+=' Resume this larger campaign with the headless tool.';
    }
  });
  state.worker.onerror=event=>{
    discoveryDone();
    $('discovery-status').textContent='Worker stopped with an error.';
    reportError(new Error(event.message||'Discovery worker failed.'));
  };
  state.worker.postMessage({
    type:inspect?'inspect':'run',config,archive
  });
}
function updateNewFamily(){
  const family=$('new-family').value,meta=FAMILIES[family];
  $('new-family-description').textContent=meta.description;
  $('new-initialization').replaceChildren(...meta.initializations.map(v=>new Option(v.replaceAll('-',' '),v)));
  $('new-initialization').value=meta.defaultInitialization||meta.initializations[0];
  updateNewNumerics();
}
function updateNewNumerics(){
  const width=Number($('new-width').value),height=Number($('new-height').value);
  const eligible=['lenia','symbiotic-matter'].includes($('new-family').value)&&$('new-boundary').value==='wrap'&&(width&(width-1))===0&&(height&(height-1))===0;
  $('new-convolution').querySelector('[value="fft64-v1"]').disabled=!eligible;
  if(!eligible)$('new-convolution').value='direct';
  $('new-convolution-note').textContent=eligible?'FFT is optional and often faster for broad kernels. Reordered floating-point arithmetic may change trajectories. The selected implementation is saved with the world.':'FFT requires Lenia or symbiotic matter, wrapped boundaries and power-of-two dimensions. Direct reference preserves historical trajectories.';
}
function bind(){
  for(const [id,meta]of Object.entries(FAMILIES)){
    for(const select of ['atlas-family','new-family','discovery-family'])$(select).append(new Option(meta.name,id));
  }
  $('new-family').value='gray-scott';
  updateNewFamily();
  $('atlas-search').addEventListener('input',renderAtlas);
  $('atlas-family').addEventListener('change',renderAtlas);
  $('play-toggle').addEventListener('click',()=>{
    if(!state.loading)setPlaying(!state.playing);
  });
  $('step-world').addEventListener('click',safe(()=>{
    if(state.loading||state.failed)return;
    setPlaying(false);
    advanceWorld(state.world,1);
    state.needsRender=true;
    sample('single-step');
    state.nextSample=state.world.tick+state.sampleEvery;
    draw();
  }));
  $('reset-world').addEventListener('click',safe(()=>loadWorld(state.world.definition,{
    warm:false,play:state.playing
  })));
  $('cancel-loading').addEventListener('click',()=>state.skipWarm=true);
  $('new-experiment').addEventListener('click',()=>$('new-dialog').showModal());
  $('open-discovery').addEventListener('click',()=>$('discovery-dialog').showModal());
  $('discovery-objective').addEventListener('change',()=>{
    if(['resource-network','persistent-resource-network'].includes($('discovery-objective').value)){$('discovery-family').value='foraging-garden';$('discovery-strategy').value='map-elites';}
  });
  $('discovery-family').addEventListener('change',()=>{
    if($('discovery-family').value!=='foraging-garden'&&['resource-network','persistent-resource-network'].includes($('discovery-objective').value))$('discovery-objective').value='dynamic-structure';
  });
  $('discovery-strategy').addEventListener('change',()=>{$('discovery-objective').disabled=$('discovery-strategy').value!=='map-elites';});
  $('open-help').addEventListener('click',()=>$('help-dialog').showModal());
  document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>$(b.dataset.close).close()));
  document.querySelectorAll('[data-panel]').forEach(tab=>{
    tab.addEventListener('click',()=>showPanel(tab.dataset.panel));
    tab.addEventListener('keydown',event=>{
      if(!['ArrowLeft','ArrowRight'].includes(event.key))return;
      event.preventDefault();
      const tabs=[...document.querySelectorAll('[data-panel]')],index=tabs.indexOf(tab),next=tabs[(index+(event.key==='ArrowRight'?1:2))%3];
      showPanel(next.dataset.panel);
      next.focus();
    });
  });
  document.querySelectorAll('[data-tool]').forEach(b=>b.addEventListener('click',()=>setTool(b.dataset.tool)));
  $('brush-radius').addEventListener('input',()=>$('brush-radius-value').value=$('brush-radius').value);
  $('fit-view').addEventListener('click',()=>{
    state.zoom=1;
    state.panX=0;
    state.panY=0;
    fitCanvas();
  });
  $('fullscreen').addEventListener('click',()=>{
    const on=document.body.classList.toggle('observation-mode');
    $('fullscreen').setAttribute('aria-label',on?'Exit observation mode':'Enter observation mode');
    fitCanvas();
    toast(on?'Observation mode. Press Escape to return.':'Laboratory view restored.');
  });
  for(const id of ['palette-select','channel-select','mapping-select','gain-range','composite-0','composite-1','composite-2'])$(id).addEventListener(id==='gain-range'?'input':'change',safe(()=>{
    const previousChannel=state.render.channel;
    state.render={
      palette:$('palette-select').value,channel:$('channel-select').value,mode:$('mapping-select').value,gain:Number($('gain-range').value),channels:[0,1,2].map(i=>$('composite-'+i).value)
    };
    $('composite-controls').hidden=state.render.mode!=='composite';
    if(previousChannel!==state.render.channel)state.probes.forEach(p=>p.values=[]);
    $('gain-value').value=number(state.render.gain,1);
    updateLegend();
    state.needsRender=true;
    updateProbes();
    if(!$('panel-observe').hidden)histogram($('histogram-chart'),state.world.fields[state.render.channel]);
  }));
  $('agent-overlay').addEventListener('change',()=>{state.needsRender=true;draw();});
  $('smooth-display').addEventListener('change',()=>canvas.style.imageRendering=$('smooth-display').checked?'auto':'pixelated');
  $('mutate-world').addEventListener('click',safe(()=>{
    const seed=crypto.getRandomValues(new Uint32Array(1))[0];
    const definition=mutateExperiment(currentDefinition(),seed,.1);
    definition.name=state.world.definition.name+' / mutation';
    definition.steps=0;
    toast('Starting a reproducible mutation from its recorded seed.');
    return loadWorld(definition,{
      warm:false
    });
  }));
  $('restore-parameters').addEventListener('click',safe(()=>{
    for(const [key,value]of Object.entries(state.world.definition.parameters))state.session.setParameter(key,value);
    buildParameters();
    stencilWorkshop.refresh();
    markDirty();
    toast('Original parameter values restored. Current field is preserved.');
  }));
  $('experiment-name').addEventListener('change',()=>{
    if($('experiment-name').value.trim()){
      $('world-name').textContent=$('experiment-name').value.trim();
      markDirty();
    }
  });
  $('save-definition').addEventListener('click',safe(()=>download(JSON.stringify(currentDefinition(),null,2),slug($('experiment-name').value)+'.experiment.json')));
  $('save-checkpoint').addEventListener('click',safe(()=>download(JSON.stringify(currentSnapshot()),slug($('experiment-name').value)+'-t'+state.world.tick+'.checkpoint.json')));
  $('import-experiment').addEventListener('click',()=>$('import-file').click());
  $('import-file').addEventListener('change',safe(async()=>{
    const file=$('import-file').files[0];
    $('import-file').value='';
    if(!file)return;
    if(file.size>32*1024*1024)throw new Error('Files are limited to 32 MiB.');
    const input=parseImport(await file.text());
    await loadWorld(input.value,{
      warm:false,checkpoint:['checkpoint','session'].includes(input.kind)?input.value:null,play:false
    });
    toast(input.kind==='session'?'Session, clock and intervention history restored.':input.kind==='checkpoint'?'Exact checkpoint restored, paused.':'Experiment definition loaded at tick zero, paused.');
  }));
  $('capture-checkpoint').addEventListener('click',safe(captureCheckpoint));
  $('hash-world').addEventListener('click',safe(()=>$('world-hash').textContent=state.world.hash()));
  $('export-metrics').addEventListener('click',safe(()=>download(csv(state.trace),slug($('experiment-name').value)+'-measurements.csv','text/csv')));
  $('export-image').addEventListener('click',safe(()=>{
    draw();
    canvas.toBlob(blob=>{
      if(blob)download(blob,slug($('experiment-name').value)+'-t'+state.world.tick+'.png','image/png');
      else toast('PNG export failed.',true);
    },'image/png');
  }));
  $('pin-world').addEventListener('click',safe(pinWorld));
  $('comparison-sync').addEventListener('change',()=>{
    if(!state.pinned)return;
    state.pinned.sync=$('comparison-sync').checked;
    updateComparison();
  });
  $('guarded-stepping').addEventListener('change',()=>{state.session.guarded=$('guarded-stepping').checked;updateSessionReadout();});
  $('save-session').addEventListener('click',safe(()=>{
    const text=JSON.stringify(state.session.document());
    if(new Blob([text]).size>32*1024*1024)throw new Error('Session exceeds 32 MiB; export an exact checkpoint instead.');
    download(text,slug($('experiment-name').value)+'.session.json');
  }));
  $('rebase-history').addEventListener('click',safe(()=>{state.session.rebaseHistory();updateSessionReadout();toast('New recording begins at the current checkpoint. Model time is preserved.');}));
  $('verify-history').addEventListener('click',safe(async()=>{
    if(state.replayJob){state.replayJob.stop=true;return;}
    setPlaying(false);const job={stop:false},document=state.session.document();state.replayJob=job;
    $('verify-history').textContent='Stop verification';
    try{
      const result=await replaySessionAsync(document,{shouldStop:()=>job.stop,onProgress:p=>{$('replay-status').textContent=`Verifying ${p.completed} / ${p.total} ticks · ${p.events} / ${p.totalEvents} interventions`;}});
      $('replay-status').textContent=result.cancelled?'Verification stopped. Current world and recording are unchanged.':'Exact replay verified: '+result.hash;
      if(!result.cancelled)toast('Interventions and model time replayed exactly: '+result.hash);
    }finally{if(state.replayJob===job)state.replayJob=null;$('verify-history').textContent='Verify replay';}
  }));
  $('close-comparison').addEventListener('click',()=>{
    state.pinned=null;
    $('comparison-panel').hidden=true;
  });
  $('restore-comparison').addEventListener('click',safe(()=>loadWorld(null,{
    checkpoint:state.pinned.session.document(),play:false
  })));
  $('clear-probes').addEventListener('click',()=>{
    state.probes=[];
    updateProbes();
  });
  $('new-family').addEventListener('change',updateNewFamily);
  for(const id of ['new-width','new-height','new-boundary'])$(id).addEventListener('change',updateNewNumerics);
  $('random-seed').addEventListener('click',()=>$('new-seed').value=crypto.getRandomValues(new Uint32Array(1))[0]);
  $('new-form').addEventListener('submit',safe(async event=>{
    event.preventDefault();
    const family=$('new-family').value;
    const definition=createExperiment(family,{
      name:'Untitled '+FAMILIES[family].name,seed:Number($('new-seed').value),width:Number($('new-width').value),height:Number($('new-height').value),boundary:$('new-boundary').value,initialization:{
        kind:$('new-initialization').value,density:Number($('new-density').value)
      },steps:0,...($('new-convolution').value==='fft64-v1'?{numerics:{schemaVersion:1,convolution:'fft64-v1'}}:{})
    });
    $('new-dialog').close();
    await loadWorld(definition,{
      warm:false
    });
  }));
  $('discovery-form').addEventListener('submit',safe(startDiscovery));
  $('resume-discovery').addEventListener('click',safe(event=>startDiscovery(event,state.campaign?.archive)));
  $('archive-family').addEventListener('change',safe(()=>{state.archivePage=0;state.archiveSelected=null;refreshArchiveView();}));
  $('archive-previous').addEventListener('click',safe(()=>{state.archivePage--;refreshArchiveView();}));
  $('archive-next').addEventListener('click',safe(()=>{state.archivePage++;refreshArchiveView();}));
  $('archive-clear-selection').addEventListener('click',safe(()=>{state.archiveSelected=null;refreshArchiveView();}));
  $('archive-map').addEventListener('click',safe(event=>{
    const archive=state.campaign?.archive;if(!archive)return;const canvas=$('archive-map'),rect=canvas.getBoundingClientRect(),bins=archive.config.bins;
    const x=Math.floor((event.clientX-rect.left)/rect.width*bins),y=bins-1-Math.floor((event.clientY-rect.top)/rect.height*bins);
    const id=state.archiveMapCells?.[`${x}:${y}`];if(id){state.archiveSelected=id;state.archivePage=0;refreshArchiveView();}
  }));
  $('import-campaign').addEventListener('click',()=>$('campaign-file').click());
  $('campaign-file').addEventListener('change',safe(async()=>{
    const file=$('campaign-file').files[0];$('campaign-file').value='';if(!file)return;
    const value=await readJsonFile(file,{maxBytes:128*1024*1024}),archive=value.archive||value;
    if(archive.schema!=='microcosm/quality-diversity')throw new Error('Select a versioned quality-diversity archive.');
    startDiscovery(null,archive,true);
  }));
  $('stop-discovery').addEventListener('click',()=>{
    state.worker?.postMessage({
      type:'stop'
    });
    $('stop-discovery').disabled=true;
    $('discovery-status').textContent='Stopping after the current bounded batch…';
  });
  $('export-campaign').addEventListener('click',safe(()=>download(JSON.stringify(state.campaign.archive||state.campaign,null,2),slug(state.campaign.config?.id||'campaign')+'.json')));
  const stage=$('scope-stage');
  stage.addEventListener('contextmenu',event=>event.preventDefault());
  stage.addEventListener('pointerdown',safe(event=>{
    if(!state.world||state.loading||event.target.closest('button'))return;
    event.preventDefault();
    stage.focus({
      preventScroll:true
    });
    stage.setPointerCapture(event.pointerId);
    const pan=state.tool==='pan'||event.button===1||event.button===2;
    state.pointer={
      id:event.pointerId,pan,startX:event.clientX,startY:event.clientY,panX:state.panX,panY:state.panY,last:null
    };
    if(pan){
      stage.style.cursor='grabbing';
      return;
    }
    const point=pointerPosition(event);
    if(stencilWorkshop.pointerDown(point))return;
    if(state.tool==='probe'){
      addProbe(point);
      state.pointer=null;
    }
    else paintPoint(point);
  }));
  stage.addEventListener('pointermove',event=>{
    if(!state.world)return;
    updateCursor(event);
    stencilWorkshop.pointerMove(pointerPosition(event));
    if(!state.pointer||state.pointer.id!==event.pointerId)return;
    if(state.pointer.pan){
      state.panX=state.pointer.panX+event.clientX-state.pointer.startX;
      state.panY=state.pointer.panY+event.clientY-state.pointer.startY;
      fitCanvas();
    }
    else if(!state.pointer.failed&&!['select','stamp'].includes(state.tool)){
      try{
        paintPoint(pointerPosition(event));
      }
      catch(error){
        state.pointer.failed=true;
        reportError(error);
      }
    }
  });
  const release=()=>{
    stencilWorkshop.pointerUp();
    if(state.pointer?.last&&!state.pointer.pan)sample('intervention');
    state.pointer=null;
    stage.style.cursor=state.tool==='pan'?'grab':'crosshair';
  };
  stage.addEventListener('pointerup',release);
  stage.addEventListener('pointercancel',release);
  stage.addEventListener('lostpointercapture',release);
  stage.addEventListener('pointerleave',()=>$('brush-cursor').hidden=true);
  stage.addEventListener('wheel',event=>{
    if(!state.world)return;
    event.preventDefault();
    state.zoom=clamp(state.zoom*Math.exp(-event.deltaY*.0015),.4,10);
    fitCanvas();
    updateCursor(event);
  },{
    passive:false
  });
  stage.addEventListener('dblclick',()=>{
    state.zoom=1;
    state.panX=0;
    state.panY=0;
    fitCanvas();
  });
  window.addEventListener('keydown',safe(event=>{
    if(event.target.matches('input,select,textarea')||event.target.isContentEditable||document.querySelector('dialog[open]'))return;
    const key=event.key.toLowerCase();
    if(key==='escape'){
      document.body.classList.remove('observation-mode');
      fitCanvas();
      return;
    }
    if(key===' '){
      event.preventDefault();
      if(!state.loading)setPlaying(!state.playing);
    }
    else if(key==='s')$('step-world').click();
    else if(key==='r')$('reset-world').click();
    else if(key==='b')setTool('paint');
    else if(key==='e')setTool('erase');
    else if(key==='i')setTool('probe');
    else if(key==='h')setTool('pan');
    else if(key==='?')$('help-dialog').showModal();
  }));
  new ResizeObserver(()=>{
    fitCanvas();
    if(state.trace.length)lineChart($('activity-chart'),[{
      values:state.trace.map(t=>t.activity)
    }],{
      fill:true
    });
  }).observe(stage);
  window.addEventListener('beforeunload',()=>state.worker?.terminate());
}
async function init(){
  bind();
  requestAnimationFrame(frame);
  try{
    let atlas=globalThis.__MICROCOSM_OFFLINE__?.atlas;
    if(!atlas){
      const response=await fetch(new URL('../../atlas/index.json',import.meta.url));
      if(!response.ok)throw new Error(`Atlas request returned ${response.status}`);
      atlas=await response.json();
      const additions=await fetch(new URL('../../atlas/renaissance.json',import.meta.url));
      if(!additions.ok)throw new Error('Renaissance Atlas could not be loaded');
      atlas.push(...await additions.json());
    }
    if(!Array.isArray(atlas))throw new Error('Atlas index must be an array.');
    state.atlas=atlas.map(validateExperiment);
  }
  catch(error){
    console.warn('Atlas fallback:',error);
    state.atlas=Object.keys(FAMILIES).map((family,i)=>createExperiment(family,{
      id:'baseline-'+family,name:FAMILIES[family].name+' / baseline',seed:831407+i,width:128,height:128,steps:FAMILIES[family].defaultSteps||200,provenance:{
        origin:'Built-in baseline; atlas unavailable'
      },tags:['baseline']
    }));
    toast('Atlas unavailable. Built-in reproducible baselines are available.',true);
  }
  renderAtlas();
  const requested=new URL(location.href).searchParams.get('specimen');
  const def=state.atlas.find(d=>d.id===requested)||state.atlas[0];
  if(!def)throw new Error('No simulation families are available.');
  await loadWorld(def);
  document.documentElement.dataset.ready='true';
}
const stencilWorkshop=createStencilWorkshop({
  world:()=>state.world,session:()=>state.session,tool:()=>state.tool,loading:()=>state.loading,
  pause:()=>setPlaying(false),setTool,safe,toast,redraw:drawOverlays,
  changed:()=>{markDirty();state.needsRender=true;sample('stencil');draw();},
});
window.microcosmLab={
  get world(){return state.world;},get session(){return state.session;},get atlas(){return state.atlas;},
  loadWorld,setPlaying,step:(count=1)=>{advanceWorld(state.world,count);state.needsRender=true;sample('manual');draw();return state.world.hash();},
  snapshot:()=>currentSnapshot(),sessionDocument:()=>state.session.document(),get playing(){return state.playing;},get stencils(){return stencilWorkshop;}
};
init().catch(error=>{
  state.loading=false;
  $('loading-overlay').hidden=false;
  $('loading-title').textContent='The laboratory could not start.';
  $('loading-detail').textContent=error.message;
  $('cancel-loading').hidden=true;
  reportError(error);
});

function updateSessionReadout(){
  if(!state.session)return;
  const session=state.session;
  $('session-status').textContent=`${session.events.length} interventions · recording from tick ${session.origin.tick} · ${session.guarded?'guarded steps':'unguarded steps'}`;
  $('intervention-list').replaceChildren(...session.events.slice(-12).reverse().map(event=>{
    const row=document.createElement('li');
    row.textContent=`${event.tick} / ${event.type==='parameter'?event.key+' = '+event.value:event.type==='stencil'?'stamp '+event.stencil.channels.join('+')+' at '+event.x+', '+event.y:'paint '+event.channel+' at '+number(event.x,1)+', '+number(event.y,1)}`;
    return row;
  }));
}

function defaultComposite(world){const f=world.definition.family,c=FAMILIES[f].channels;return f==='foraging-garden'?['resource','trail','activity']:f==='symbiotic-matter'?['a','b','resource']:[c[0],c[1]||c[0],c[2]||c[0]];}
