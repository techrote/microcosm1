/** Fixed semantic time step, internally subdivided for positive explicit integration. */
export function grayScottStep(world) {
  const {width:w,height:h,parameters:p,_xPrev:xl,_xNext:xr,_yPrev:yu,_yNext:yd}=world;
  const micro=Math.max(1,Math.ceil(p.dt*Math.max(3,2*(p.diffusionU+1))));
  const dt=p.dt/micro, wx=.2*(1+p.anisotropy),wy=.2*(1-p.anisotropy),du=p.diffusionU,dv=p.diffusionV;
  const trail=world.fields.trail, coupling=p.trailFeed??0, feedX=world._feedX;
  world.diagnostics.substeps=micro;
  for(let k=0;k<micro;k++) {
    const u=world.fields.u,v=world.fields.v,un=world._buffers.u,vn=world._buffers.v;
    for(let y=0;y<h;y++) {const row=y*w,up=yu[y]*w,down=yd[y]*w;
      for(let x=0;x<w;x++) {
        const i=row+x,l=xl[x],r=xr[x],a=u[i],b=v[i];
        const lapU=wx*(u[row+l]+u[row+r])+wy*(u[up+x]+u[down+x])+.05*(u[up+l]+u[up+r]+u[down+l]+u[down+r])-a;
        const lapV=wx*(v[row+l]+v[row+r])+wy*(v[up+x]+v[down+x])+.05*(v[up+l]+v[up+r]+v[down+l]+v[down+r])-b;
        const feed=Math.max(0,Math.min(.15,feedX[x]+(trail?trail[i]*coupling:0))),reaction=a*b*b;
        const na=a+dt*(du*lapU-reaction+feed*(1-a)),nb=b+dt*(dv*lapV+reaction-(feed+p.kill)*b);
        if(!(na>=-1e-6&&na<=4&&nb>=-1e-6&&nb<=4)) throw new RangeError(`Chemical integration left finite bounds at cell ${i}`);
        un[i]=na<0?0:na;vn[i]=nb<0?0:nb;
      }
    }
    world.fields.u=un;world.fields.v=vn;world._buffers.u=u;world._buffers.v=v;
  }
}
export function barkleyStep(world) {
  const {width:w,height:h,parameters:p,_xPrev:xl,_xNext:xr,_yPrev:yu,_yNext:yd}=world;
  const diffusion=p.diffusion/(p.dx*p.dx),reactionBound=1+(1+p.b)/p.a;
  const maxDt=Math.min(.2/(4*diffusion),.2*p.epsilon/reactionBound),micro=Math.ceil(p.dt/maxDt),dt=p.dt/micro;
  world.diagnostics.substeps=micro;
  for(let k=0;k<micro;k++) {
    const u=world.fields.u,v=world.fields.v,un=world._buffers.u,vn=world._buffers.v;
    for(let y=0;y<h;y++) {const row=y*w,up=yu[y]*w,down=yd[y]*w;
      for(let x=0;x<w;x++) {
        const i=row+x,a=u[i],b=v[i],lap=u[row+xl[x]]+u[row+xr[x]]+u[up+x]+u[down+x]-4*a;
        const na=a+dt*(a*(1-a)*(a-(b+p.b)/p.a)/p.epsilon+diffusion*lap),nb=b+dt*(a-b);
        if(!(na>=-1e-6&&na<=1.000001&&nb>=-1e-6&&nb<=1.000001)) throw new RangeError(`Excitable integration left finite bounds at cell ${i}`);
        un[i]=Math.min(1,Math.max(0,na));vn[i]=Math.min(1,Math.max(0,nb));
      }
    }
    world.fields.u=un;world.fields.v=vn;world._buffers.u=u;world._buffers.v=v;
  }
}
