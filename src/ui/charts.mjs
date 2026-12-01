const COLORS=['#a5dbc9','#e4bf7f','#c1b7ea','#d9e6a2'];
export {
  COLORS
};
function prep(canvas){
  const w=canvas.clientWidth||canvas.width,h=canvas.clientHeight||canvas.height,dpr=Math.min(devicePixelRatio||1,2);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
    canvas.width=Math.round(w*dpr);
    canvas.height=Math.round(h*dpr);
  }
  const ctx=canvas.getContext('2d');
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,w,h);
  return {
    ctx,w,h
  };
}
export function lineChart(canvas,series,{
  min=0,max,fill=false,labels=false
}
={
}){
  const {
    ctx,w,h
  }
  =prep(canvas),pad=labels?13:3;
  let high=max??Math.max(.00001,...series.flatMap(s=>s.values.filter(Number.isFinite)));
  ctx.strokeStyle='#344236';
  ctx.lineWidth=.6;
  for(let i=1;i<=3;i++){
    const y=pad+(h-2*pad)*i/3;
    ctx.beginPath();
    ctx.moveTo(0,y);
    ctx.lineTo(w,y);
    ctx.stroke();
  }
  series.forEach((s,si)=>{
    const values=s.values.slice(-160);
    if(values.length<2)return;
    ctx.strokeStyle=s.color||COLORS[si%4];
    ctx.lineWidth=1.3;
    ctx.beginPath();
    values.forEach((v,i)=>{
      const x=i/(values.length-1)*w,y=h-pad-(Math.min(high,Math.max(min,v))-min)/(high-min||1)*(h-2*pad);
      i?ctx.lineTo(x,y):ctx.moveTo(x,y);
    });
    ctx.stroke();
    if(fill){
      ctx.lineTo(w,h-pad);
      ctx.lineTo(0,h-pad);
      ctx.closePath();
      ctx.fillStyle='#a5dbc915';
      ctx.fill();
    }
  });
  if(labels){
    ctx.font='8px monospace';
    ctx.fillStyle='#788c7a';
    ctx.fillText(high.toFixed(2),2,8);
    ctx.fillText(min.toFixed(2),2,h-1);
  }
}
export function histogram(canvas,field){
  const {
    ctx,w,h
  }
  =prep(canvas);
  const bins=new Uint32Array(32);
  for(let i=0;i<field.length;i++)bins[Math.min(31,Math.max(0,Math.floor(field[i]*32)))]++;
  const max=Math.max(1,...bins),gap=2,bar=w/32;
  ctx.fillStyle='#88bda3';
  bins.forEach((n,i)=>{
    const bh=n/max*(h-15);
    ctx.fillRect(i*bar,h-bh-12,Math.max(1,bar-gap),bh);
  });
  ctx.fillStyle='#788c7a';
  ctx.font='8px monospace';
  ctx.fillText('0',0,h-1);
  ctx.fillText('1',w-7,h-1);
}
