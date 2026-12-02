import { ENGINE_VERSION,FAMILIES } from './metadata.mjs';
import { validateExperiment,validateParameters,finite,LIMITS } from './schema.mjs';
import { Random,latticeIndex } from './rng.mjs';
import { initialize,initializeAgents } from './initialize.mjs';
import { grayScottStep,barkleyStep } from './chemistry.mjs';
import { lifeStep,cyclicStep,buildCyclicMaps,buildLeniaKernel,leniaStep,leniaPotential } from './cellular.mjs';
import { agentStep } from './agents.mjs';
import { prepareRenaissance, renaissanceStep, refreshRenaissance, initializeRenaissanceAgents } from './renaissance.mjs';
function canonical(value) {if(Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;if(value&&typeof value==='object') return `{${Object.keys(value).sort().map(k=>`${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;return JSON.stringify(value);}
export class World {
  constructor(input) {
    this.definition=validateExperiment(input);const d=this.definition;
    this.width=d.width;this.height=d.height;this.tick=0;this.parameters={...d.parameters};this._rng=new Random(d.seed);
    this.fields={};this._buffers={};this.diagnostics={substeps:1};
    const w=this.width,h=this.height,n=w*h;
    for(const key of FAMILIES[d.family].channels) {this.fields[key]=new Float32Array(n);this._buffers[key]=new Float32Array(n);}
    this._xPrev=Int32Array.from({length:w},(_,x)=>latticeIndex(x-1,w,d.boundary));this._xNext=Int32Array.from({length:w},(_,x)=>latticeIndex(x+1,w,d.boundary));
    this._yPrev=Int32Array.from({length:h},(_,y)=>latticeIndex(y-1,h,d.boundary));this._yNext=Int32Array.from({length:h},(_,y)=>latticeIndex(y+1,h,d.boundary));
    if(d.family==='cyclic') {this._states=new Uint8Array(n);this._nextStates=new Uint8Array(n);buildCyclicMaps(this);}
    if(d.family==='lenia') buildLeniaKernel(this);
    if(d.family==='physarum'||d.family==='hybrid'||FAMILIES[d.family].hasAgents) {this.agents={x:new Float32Array(this.parameters.agentCount),y:new Float32Array(this.parameters.agentCount),angle:new Float32Array(this.parameters.agentCount)};this._deposits=new Uint16Array(n);}
    prepareRenaissance(this);this._rebuildFeed();initialize(this);if(d.family==='lenia') leniaPotential(this);
  }
  get field() {return this.fields[FAMILIES[this.definition.family].defaultChannel];}
  _rebuildFeed() {if(this.parameters.feed!==undefined) this._feedX=Float64Array.from({length:this.width},(_,x)=>this.parameters.feed+this.parameters.feedGradient*(2*x/(this.width-1)-1));}
  step(count=1) {
    finite(count,'step count',0,LIMITS.maxSteps,true);
    if(this.tick+count>Number.MAX_SAFE_INTEGER) throw new RangeError('Tick counter overflow');
    for(let k=0;k<count;k++) {
      switch(this.definition.family) {
        case 'gray-scott':grayScottStep(this);break;
        case 'barkley':barkleyStep(this);break;
        case 'life':lifeStep(this);break;
        case 'cyclic':cyclicStep(this);break;
        case 'lenia':leniaStep(this);break;
        case 'physarum':agentStep(this);break;
        case 'hybrid':agentStep(this);grayScottStep(this);break;
        default:if(!renaissanceStep(this)) throw new RangeError(`Unknown simulation family: ${this.definition.family}`);
      }
      this.tick++;
    }
    return this;
  }
  setParameter(key,value) {
    const next=validateParameters(this.definition.family,{...this.parameters,[key]:value}),previous=this.parameters;
    this.parameters=next;
    if(key==='agentCount'&&next.agentCount!==previous.agentCount) {
      const old=this.agents,n=next.agentCount;
      this.agents={x:new Float32Array(n),y:new Float32Array(n),angle:new Float32Array(n)};
      for(const field of ['x','y','angle']) this.agents[field].set(old[field].subarray(0,n));
      if(!initializeRenaissanceAgents(this,old.x.length))initializeAgents(this,old.x.length);
    }
    if(this.definition.family==='cyclic') {
      if(key==='radius') buildCyclicMaps(this);
      if(key==='states') for(let i=0;i<this._states.length;i++) {this._states[i]%=next.states;this.fields.phase[i]=this._states[i]/(next.states-1);}
    }
    if(this.definition.family==='lenia'&&['radius','kernelPeak','kernelWidth'].includes(key)) {buildLeniaKernel(this);leniaPotential(this);}
    this._rebuildFeed();refreshRenaissance(this,key);return this;
  }
  paint(x,y,radius,value,channel=FAMILIES[this.definition.family].defaultChannel) {
    finite(x,'paint x',-1000000,1000000);finite(y,'paint y',-1000000,1000000);this._validateBrush(radius,value,channel);
    const changed=this._paintPoint(x,y,radius,value,channel);this._refreshPaint();return changed;
  }
  /** One authoring path, with one derived-field refresh after validated edits. */
  paintBatch(points,radius,value,channel=FAMILIES[this.definition.family].defaultChannel) {
    if(!Array.isArray(points)||points.length>4096)throw new RangeError('Paint path must contain at most 4096 points');
    this._validateBrush(radius,value,channel);
    // Read all user values first. An invalid late point cannot partially apply
    // a stroke, and caller-owned objects cannot change after validation.
    const path=Array.from(points,point=>{
      if(!point||typeof point!=='object'||(Array.isArray(point)&&point.length!==2))throw new TypeError('Paint points must be [x,y] pairs or {x,y} records');
      const x=Array.isArray(point)?point[0]:point.x,y=Array.isArray(point)?point[1]:point.y;
      return [finite(x,'paint x',-1000000,1000000),finite(y,'paint y',-1000000,1000000)];
    });
    let changed=0;for(const [x,y]of path)changed+=this._paintPoint(x,y,radius,value,channel);
    if(path.length)this._refreshPaint();return changed;
  }
  _validateBrush(radius,value,channel) {
    finite(radius,'paint radius',.25,128);finite(value,'paint value',0,1);
    if(!Object.hasOwn(this.fields,channel)) throw new RangeError(`Unknown paint channel: ${channel}`);
    if(channel==='potential'||FAMILIES[this.definition.family].derivedChannels?.includes(channel)) throw new RangeError(`${channel} is a derived channel; paint an evolving field instead`);
  }
  _paintPoint(x,y,radius,value,channel) {
    const d=this.definition,w=this.width,h=this.height,r2=radius*radius,field=this.fields[channel];let changed=0;
    for(let yy=Math.floor(y-radius);yy<=Math.ceil(y+radius);yy++) for(let xx=Math.floor(x-radius);xx<=Math.ceil(x+radius);xx++) {
      if((xx-x)**2+(yy-y)**2>r2) continue;
      if(d.boundary==='reflect'&&(xx<0||xx>=w||yy<0||yy>=h)) continue;
      const i=latticeIndex(yy,h,d.boundary)*w+latticeIndex(xx,w,d.boundary);
      field[i]=value;
      if(d.family==='life') field[i]=value>=.5?1:0;
      if(d.family==='cyclic') {this._states[i]=Math.round(value*(this.parameters.states-1));field[i]=this._states[i]/(this.parameters.states-1);}
      if((d.family==='gray-scott'||d.family==='hybrid'||d.family==='chemical-weather')&&channel==='v') this.fields.u[i]=1-.5*value;
      if((d.family==='barkley'||d.family==='memory-excitable')&&channel==='u') this.fields.v[i]=0;
      changed++;
    }
    return changed;
  }
  _refreshPaint() {if(this.definition.family==='lenia')leniaPotential(this);refreshRenaissance(this);}
  snapshot() {
    return {schemaVersion:1,kind:'checkpoint',engineVersion:ENGINE_VERSION,definition:JSON.parse(JSON.stringify(this.definition)),tick:this.tick,parameters:{...this.parameters},rngState:this._rng.state,fields:Object.fromEntries(Object.entries(this.fields).map(([k,v])=>[k,Array.from(v)])),...(this.agents?{agents:Object.fromEntries(Object.entries(this.agents).map(([k,v])=>[k,Array.from(v)]))}:{})};
  }
  hash() {
    let h1=2166136261,h2=0x9e3779b9;
    const add=byte=>{h1=Math.imul(h1^byte,16777619);h2=Math.imul(h2^byte,0x85ebca6b);h2^=h2>>>13;};
    const text=canonical({engine:ENGINE_VERSION,family:this.definition.family,width:this.width,height:this.height,boundary:this.definition.boundary,seed:this.definition.seed,tick:this.tick,parameters:this.parameters,rng:this._rng.state,...(this.definition.numerics?{numerics:this.definition.numerics}:{})});
    for(let i=0;i<text.length;i++){const c=text.charCodeAt(i);add(c&255);add(c>>>8);}
    for(const [name,array] of Object.entries({...this.fields,...(this.agents?{agentX:this.agents.x,agentY:this.agents.y,agentAngle:this.agents.angle}:{})}).sort(([a],[b])=>a.localeCompare(b))) {
      for(let i=0;i<name.length;i++) add(name.charCodeAt(i));
      const bytes=new Uint8Array(array.buffer,array.byteOffset,array.byteLength);for(let i=0;i<bytes.length;i++) add(bytes[i]);
    }
    return (h1>>>0).toString(16).padStart(8,'0')+(h2>>>0).toString(16).padStart(8,'0');
  }
}
export function createWorld(definition) {return new World(definition);}
export function restoreWorld(checkpoint) {
  if(!checkpoint||typeof checkpoint!=='object'||checkpoint.schemaVersion!==1||checkpoint.kind!=='checkpoint'||checkpoint.engineVersion!==ENGINE_VERSION) throw new RangeError('Unsupported checkpoint format or engine version');
  const definition=validateExperiment(checkpoint.definition),parameters=validateParameters(definition.family,checkpoint.parameters),n=definition.width*definition.height;
  const tick=finite(checkpoint.tick,'checkpoint.tick',0,Number.MAX_SAFE_INTEGER,true),rngState=finite(checkpoint.rngState,'checkpoint.rngState',0,0xffffffff,true);
  if(!checkpoint.fields||typeof checkpoint.fields!=='object') throw new TypeError('Checkpoint fields are missing');
  const channels=FAMILIES[definition.family].channels;
  if(Object.keys(checkpoint.fields).length!==channels.length) throw new RangeError('Checkpoint has unexpected fields');
  const checked={};
  for(const key of channels) {
    const data=checkpoint.fields[key];
    if(!Array.isArray(data)||data.length!==n) throw new RangeError(`Checkpoint field ${key} must contain exactly ${n} values`);
    const max=FAMILIES[definition.family].channelMax?.[key]??(definition.family==='gray-scott'||definition.family==='hybrid'?(key==='trail'?1:4):1);
    for(const value of data) finite(value,`checkpoint.fields.${key}`,0,max);
    if(definition.family==='life'&&data.some(v=>v!==0&&v!==1)) throw new RangeError('Life checkpoint cells must be binary');
    if(definition.family==='cyclic'&&data.some(v=>Math.abs(v*(parameters.states-1)-Math.round(v*(parameters.states-1)))>1e-5)) throw new RangeError('Cyclic checkpoint phases must encode integer states');
    checked[key]=data;
  }
  const hasAgents=definition.family==='physarum'||definition.family==='hybrid'||FAMILIES[definition.family].hasAgents;
  if(hasAgents) {
    if(!checkpoint.agents||typeof checkpoint.agents!=='object'||Object.keys(checkpoint.agents).length!==3) throw new TypeError('Checkpoint agents are missing or malformed');
    for(const key of ['x','y','angle']) {
      const data=checkpoint.agents[key];if(!Array.isArray(data)||data.length!==parameters.agentCount) throw new RangeError(`Checkpoint agent ${key} length does not match population`);
      const max=key==='x'?definition.width:key==='y'?definition.height:2*Math.PI+.000001;
      for(const value of data) {finite(value,`checkpoint.agents.${key}`,0,max);if(key!=='angle'&&value>=max) throw new RangeError('Agent coordinate lies outside world');}
    }
  } else if(checkpoint.agents!==undefined) throw new RangeError('This family does not have agents');
  const world=new World({...definition,parameters});world.definition=definition;world.parameters=parameters;world.tick=tick;world._rng.state=rngState;
  for(const key of channels) world.fields[key].set(checked[key]);
  if(hasAgents) for(const key of ['x','y','angle']) world.agents[key].set(checkpoint.agents[key]);
  if(definition.family==='cyclic') for(let i=0;i<n;i++) world._states[i]=Math.round(world.fields.phase[i]*(parameters.states-1));
  world._rebuildFeed();return world;
}
