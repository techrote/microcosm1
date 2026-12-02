import { latticeIndex, clamp01 } from './rng.mjs';
import { FFTConvolution } from './fft-convolution.mjs';
export function lifeStep(world) {
  const {width:w,height:h,parameters:p,_xPrev:xl,_xNext:xr,_yPrev:yu,_yNext:yd}=world,a=world.fields.cells,b=world._buffers.cells;
  for(let y=0;y<h;y++) {const row=y*w,up=yu[y]*w,down=yd[y]*w;
    for(let x=0;x<w;x++) {const i=row+x,l=xl[x],r=xr[x],count=a[row+l]+a[row+r]+a[up+x]+a[down+x]+a[up+l]+a[up+r]+a[down+l]+a[down+r];b[i]=((a[i]?p.survivalMask:p.birthMask)>>count)&1;}
  }
  world.fields.cells=b;world._buffers.cells=a;
}
export function cyclicStep(world) {
  const {width:w,height:h,parameters:p,_states:a,_nextStates:b}=world,rad=p.radius,states=p.states,threshold=p.threshold;
  const phase=world.fields.phase,maps=world._cyclicMaps;
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const i=y*w+x,target=(a[i]+1)%states;let count=0;
    for(let dy=-rad;dy<=rad;dy++) {const row=maps.y[dy+rad][y]*w;
      for(let dx=-rad;dx<=rad;dx++) if(dx||dy) count+=a[row+maps.x[dx+rad][x]]===target?1:0;
    }
    const state=count>=threshold?target:a[i];b[i]=state;phase[i]=state/(states-1);
  }
  world._states=b;world._nextStates=a;
}
export function buildCyclicMaps(world) {
  const r=world.parameters.radius,b=world.definition.boundary,w=world.width,h=world.height;
  world._cyclicMaps={x:[],y:[]};
  for(let d=-r;d<=r;d++) {world._cyclicMaps.x.push(Int32Array.from({length:w},(_,x)=>latticeIndex(x+d,w,b)));world._cyclicMaps.y.push(Int32Array.from({length:h},(_,y)=>latticeIndex(y+d,h,b)));}
}
export function buildLeniaKernel(world) {
  const {radius:R,kernelPeak:peak,kernelWidth:sigma}=world.parameters,w=world.width,h=world.height;
  const stride=w+2*R,offsets=[],weights=[];let total=0;
  for(let dy=-R;dy<=R;dy++) for(let dx=-R;dx<=R;dx++) {
    const r=Math.hypot(dx,dy)/R;
    if(r<=1&&r>0) {const weight=Math.exp(-.5*((r-peak)/sigma)**2);offsets.push(dy*stride+dx);weights.push(weight);total+=weight;}
  }
  world._kernel={radius:R,stride,offsets:Int32Array.from(offsets),weights:Float64Array.from(weights,v=>v/total),padded:new Float32Array(stride*(h+2*R)),xMap:Int32Array.from({length:stride},(_,x)=>latticeIndex(x-R,w,world.definition.boundary)),yMap:Int32Array.from({length:h+2*R},(_,y)=>latticeIndex(y-R,h,world.definition.boundary))};
  if(world.definition.numerics?.convolution==='fft64-v1')world._kernel.fft=new FFTConvolution(w,h,world._kernel);
}
export function leniaPotential(world) {
  const {width:w,height:h}=world,a=world.fields.mass,potential=world.fields.potential,k=world._kernel;
  if(k.fft){k.fft.convolve(a,potential);return;}
  const {radius:R,stride,offsets,weights,padded,xMap,yMap}=k;
  for(let y=0;y<yMap.length;y++) {const source=yMap[y]*w,target=y*stride;for(let x=0;x<stride;x++) padded[target+x]=a[source+xMap[x]];}
  for(let y=0;y<h;y++) {const row=(y+R)*stride+R,target=y*w;
    for(let x=0;x<w;x++) {let value=0;const at=row+x;for(let q=0;q<offsets.length;q++) value+=padded[at+offsets[q]]*weights[q];potential[target+x]=value;}
  }
}
export function leniaStep(world) {
  leniaPotential(world);
  const a=world.fields.mass,b=world._buffers.mass,u=world.fields.potential,{mu,sigma,dt}=world.parameters,inverse=1/(2*sigma*sigma);
  for(let i=0;i<a.length;i++) {const delta=u[i]-mu,value=a[i]+dt*(2*Math.exp(-delta*delta*inverse)-1);if(!Number.isFinite(value)) throw new RangeError('Continuous automaton produced a nonfinite value');b[i]=clamp01(value);}
  world.fields.mass=b;world._buffers.mass=a;
}
