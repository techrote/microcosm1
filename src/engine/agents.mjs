import { modulo, TAU, latticeIndex } from './rng.mjs';
function sample(world,x,y) {return latticeIndex(Math.floor(y),world.height,world.definition.boundary)*world.width+latticeIndex(Math.floor(x),world.width,world.definition.boundary);}
/** Synchronous sensing: all agents read the same old fields before deposits apply. */
export function agentStep(world) {
  const {width:w,height:h,parameters:p,agents:a,_xPrev:xl,_xNext:xr,_yPrev:yu,_yNext:yd,_rng:rng}=world;
  const trail=world.fields.trail,next=world._buffers.trail,chem=world.fields.v,counts=world._deposits;
  const sense=p.chemistrySense??0,wrap=world.definition.boundary==='wrap';counts.fill(0);
  for(let y=0;y<h;y++) {const row=y*w,up=yu[y]*w,down=yd[y]*w;
    for(let x=0;x<w;x++) {const i=row+x,l=xl[x],r=xr[x],v=trail[i];const lap=.2*(trail[row+l]+trail[row+r]+trail[up+x]+trail[down+x])+.05*(trail[up+l]+trail[up+r]+trail[down+l]+trail[down+r])-v;next[i]=(v+p.trailDiffusion*lap)*(1-p.decay);}
  }
  for(let j=0;j<a.x.length;j++) {
    const x=a.x[j],y=a.y[j];let theta=a.angle[j];
    const fi=sample(world,x+Math.cos(theta)*p.sensorDistance,y+Math.sin(theta)*p.sensorDistance);
    const li=sample(world,x+Math.cos(theta-p.sensorAngle)*p.sensorDistance,y+Math.sin(theta-p.sensorAngle)*p.sensorDistance);
    const ri=sample(world,x+Math.cos(theta+p.sensorAngle)*p.sensorDistance,y+Math.sin(theta+p.sensorAngle)*p.sensorDistance);
    const f=trail[fi]+(chem?sense*chem[fi]:0),l=trail[li]+(chem?sense*chem[li]:0),r=trail[ri]+(chem?sense*chem[ri]:0);
    if(f<l&&f<r) theta+=(rng.next()<.5?-1:1)*p.turnAngle;
    else if(l>r&&l>f) theta-=p.turnAngle;
    else if(r>l&&r>f) theta+=p.turnAngle;
    theta+=(rng.next()-.5)*2*p.wander;
    let nx=x+Math.cos(theta)*p.speed,ny=y+Math.sin(theta)*p.speed;
    if(wrap) {nx=modulo(nx,w);ny=modulo(ny,h);}
    else {
      if(nx<0||nx>=w) {nx=nx<0?-nx:2*w-nx;theta=Math.PI-theta;}
      if(ny<0||ny>=h) {ny=ny<0?-ny:2*h-ny;theta=-theta;}
      nx=Math.min(w-1e-4,Math.max(0,nx));ny=Math.min(h-1e-4,Math.max(0,ny));
    }
    a.x[j]=nx;a.y[j]=ny;a.angle[j]=modulo(theta,TAU);
    // Float32 rounding at the upper edge must not address the next row.
    if(a.x[j]>=w) a.x[j]=w-1e-4;if(a.y[j]>=h) a.y[j]=h-1e-4;
    counts[Math.floor(a.y[j])*w+Math.floor(a.x[j])]++;
  }
  const u=world.fields.u,chemicalDeposit=p.chemicalDeposit??0;
  for(let i=0;i<next.length;i++) {
    if(counts[i]) {
      next[i]=1-(1-next[i])*Math.pow(1-p.deposit,counts[i]);
      if(chem&&chemicalDeposit) {const transfer=u[i]*(1-Math.exp(-chemicalDeposit*counts[i]));u[i]-=transfer;chem[i]+=transfer;}
    }
    if(!(next[i]>=-1e-6&&next[i]<=1.000001)) throw new RangeError('Trail left finite bounds');
    if(next[i]<0) next[i]=0;
  }
  world.fields.trail=next;world._buffers.trail=trail;
}
