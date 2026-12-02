import { clamp01, TAU, latticeIndex } from './rng.mjs';
import { initializeRenaissance } from './renaissance.mjs';
function disk(world,cx,cy,radius,visit) {
  const {width:w,height:h,definition:{boundary}}=world;
  for(let yy=Math.floor(cy-radius);yy<=Math.ceil(cy+radius);yy++) for(let xx=Math.floor(cx-radius);xx<=Math.ceil(cx+radius);xx++) {
    const d=Math.hypot(xx-cx,yy-cy); if(d<=radius) visit(latticeIndex(yy,h,boundary)*w+latticeIndex(xx,w,boundary),d/radius);
  }
}
export function initialize(world) {
  if(initializeRenaissance(world)) return;
  const {width:w,height:h,fields:f,definition:d,parameters:p,_rng:rng}=world;
  const rand=()=>rng.next(), n=w*h, kind=d.initialization.kind, density=d.initialization.density, small=Math.min(w,h);
  if(d.family==='gray-scott'||d.family==='hybrid') {
    f.u.fill(1);
    const spot=(x,y,r)=>disk(world,x,y,r,i=>{f.u[i]=.5+.02*rand();f.v[i]=.24+.04*rand();});
    if(kind==='noise') for(let i=0;i<n;i++) { const z=Math.min(.5,density*(.5+rand()));f.v[i]=z;f.u[i]=1-z*1.8; }
    else if(kind==='center') spot(w/2,h/2,Math.max(3,small*.08));
    else if(kind==='ring') { for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(Math.abs(Math.hypot(x-w/2,y-h/2)-small*.22)<2.5) {const i=y*w+x;f.u[i]=.5;f.v[i]=.26+.02*rand();} }
    else if(kind==='stripes') {for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(Math.sin((x+y*.3)*TAU/18)>.6) {const i=y*w+x;f.u[i]=.5;f.v[i]=.25+.02*rand();}}
    else for(let k=0;k<Math.ceil(n*density/350);k++) spot(rand()*w,rand()*h,2.5+rand()*3.5);
  } else if(d.family==='barkley') {
    if(kind==='spiral') { for(let y=0;y<h;y++) for(let x=0;x<w;x++) {const i=y*w+x;f.u[i]=x<w*.5?1:0;f.v[i]=y>h*.5?.75:0;} }
    else if(kind==='wave') {for(let y=0;y<h;y++) for(let x=0;x<Math.max(3,w*.06);x++) f.u[y*w+x]=1;}
    else if(kind==='ring') {for(let y=0;y<h;y++) for(let x=0;x<w;x++) {const dist=Math.hypot(x-w/2,y-h/2);f.u[y*w+x]=Math.abs(dist-small*.2)<2?1:0;f.v[y*w+x]=dist<small*.2-2?.7:0;}}
    else if(kind==='noise') {for(let i=0;i<n;i++) {f.u[i]=rand()<density?1:0;f.v[i]=rand()*.6;}}
    else for(let k=0;k<Math.ceil(n*density/400);k++) disk(world,rand()*w,rand()*h,3+rand()*3,i=>{f.u[i]=1;});
  } else if(d.family==='cyclic') {
    const states=p.states;
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      let state;
      if(kind==='noise') state=Math.floor(rand()*states);
      else if(kind==='stripes') state=Math.floor(x/4)%states;
      else { const angle=(Math.atan2(y-h/2,x-w/2)+Math.PI)/TAU, radial=kind==='spiral'?Math.hypot(x-w/2,y-h/2)/16:0; state=Math.floor((angle+radial)*states)%states; }
      world._states[y*w+x]=state;f.phase[y*w+x]=state/(states-1);
    }
  } else if(d.family==='life') {
    const stamp=(shape,cx,cy)=>{for(const [x,y] of shape) f.cells[latticeIndex(cy+y,h,d.boundary)*w+latticeIndex(cx+x,w,d.boundary)]=1;};
    if(kind==='noise') for(let i=0;i<n;i++) f.cells[i]=rand()<density?1:0;
    else if(kind==='oscillator') stamp([[0,-1],[0,0],[0,1]],w>>1,h>>1);
    else if(kind==='acorn') stamp([[1,0],[3,1],[0,2],[1,2],[4,2],[5,2],[6,2]],(w>>1)-3,(h>>1)-1);
    else if(kind==='r-pentomino') stamp([[1,0],[2,0],[0,1],[1,1],[1,2]],(w>>1)-1,(h>>1)-1);
    else {const shape=[[1,0],[2,1],[0,2],[1,2],[2,2]];for(let y=4;y<h-3;y+=16) for(let x=4;x<w-3;x+=16) stamp(shape,x,y);}
  } else if(d.family==='lenia') {
    const R=p.radius;
    const blob=(x,y,r=R)=>disk(world,x,y,r,(i,t)=>{f.mass[i]=Math.max(f.mass[i],.85*Math.exp(-3*t*t));});
    if(kind==='noise') for(let i=0;i<n;i++) f.mass[i]=clamp01(density*(.5+rand()));
    else if(kind==='center') blob(w/2,h/2,R*1.2);
    else if(kind==='ring') {for(let y=0;y<h;y++) for(let x=0;x<w;x++) {const t=(Math.hypot(x-w/2,y-h/2)-R*1.1)/(R*.25);f.mass[y*w+x]=.85*Math.exp(-.5*t*t);}}
    else if(kind==='lattice') {for(let y=R*2;y<h;y+=R*3) for(let x=R*2;x<w;x+=R*3) blob(x,y,R);}
    else for(let j=0;j<Math.max(1,Math.round(n*density/(16*R*R)));j++) blob(rand()*w,rand()*h,R*(.8+.5*rand()));
  }
  if(world.agents) initializeAgents(world,0);
}
export function initializeAgents(world,start=0) {
  const {width:w,height:h,definition:d,agents:a,_rng:rng}=world;
  const rand=()=>rng.next(), small=Math.min(w,h), kind=d.initialization.kind;
  for(let i=start;i<a.x.length;i++) {
    let x,y,angle=rand()*TAU;
    if(kind==='ring') {const radial=small*.32+(rand()-.5)*3;x=w/2+Math.cos(angle)*radial;y=h/2+Math.sin(angle)*radial;angle+=Math.PI;}
    else if(kind==='center') {const radial=small*.12*Math.sqrt(rand());x=w/2+Math.cos(angle)*radial;y=h/2+Math.sin(angle)*radial;}
    else if(kind==='spokes') {const spoke=Math.floor(rand()*8)*TAU/8,radial=small*.42*rand();x=w/2+Math.cos(spoke)*radial;y=h/2+Math.sin(spoke)*radial;angle=spoke+Math.PI;}
    else {x=rand()*w;y=rand()*h;}
    a.x[i]=Math.min(w-1e-4,Math.max(0,x));a.y[i]=Math.min(h-1e-4,Math.max(0,y));a.angle[i]=angle%TAU;
    const idx=Math.floor(a.y[i])*w+Math.floor(a.x[i]);world.fields.trail[idx]+=.04*(1-world.fields.trail[idx]);
  }
}
