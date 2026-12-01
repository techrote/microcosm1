import test from 'node:test';
import assert from 'node:assert/strict';
import {FAMILIES,ENGINE_VERSION,createExperiment,validateExperiment,createWorld,restoreWorld,parseLifeRule,formatLifeRule} from '../src/engine/index.mjs';
import {Random} from '../src/engine/rng.mjs';
const small=(family,extra={})=>createExperiment(family,{width:32,height:28,parameters:FAMILIES[family].parameters.agentCount?{agentCount:128}:{},...extra});
const approximate=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<=tol,`${a} differs from ${b}`);
const index=(x,n,mode)=>{if(mode==='wrap')return((x%n)+n)%n;const v=((x%(2*n))+2*n)%(2*n);return v<n?v:2*n-1-v;};

test('schema rejects wrong versions, nonfinite values, unsafe dimensions and unknown parameters',()=>{
 const good=small('gray-scott');
 for(const [key,value] of [['schemaVersion',2],['engineVersion','next'],['family','__proto__'],['width',0],['height',513],['width',32.5],['seed',-1],['seed',2**32],['seed',NaN],['boundary','unknown'],['steps',1000001]]) assert.throws(()=>validateExperiment({...good,[key]:value}));
 for(const parameters of [{feed:NaN},{feed:Infinity},{feed:null},{feed:undefined},{feed:'0.04'},{typo:1},{dt:0},null]) assert.throws(()=>validateExperiment({...good,parameters}));
 assert.throws(()=>validateExperiment({...good,provenance:{invalid:Infinity}}));
 assert.throws(()=>validateExperiment({...good,render:{channel:'oops'}}));
 assert.throws(()=>validateExperiment({...good,initialization:{kind:'oops'}}));
 assert.throws(()=>validateExperiment({...good,description:'x'.repeat(4001)}));
 assert.throws(()=>createExperiment('life',{parameters:{birthMask:3.1}}));
 assert.equal(good.engineVersion,ENGINE_VERSION);
 assert.equal(validateExperiment(good).parameters.feed,FAMILIES['gray-scott'].parameters.feed.default);
});

test('Mulberry32 has explicit reproducible state including seed zero',()=>{
 const a=new Random(0),b=new Random(0);for(let i=0;i<100;i++) assert.equal(a.next(),b.next());
 const c=new Random(a.state);assert.equal(c.next(),a.next());
 assert.notEqual(new Random(1).next(),new Random(2).next());
});

for(const family of Object.keys(FAMILIES)) {
 test(`${family}: deterministic seeds and batched stepping give identical state`,()=>{
  const d=small(family),a=createWorld(d),b=createWorld(d);
  a.step(30);for(let i=0;i<30;i++) b.step();
  assert.equal(a.hash(),b.hash());assert.deepEqual(a.snapshot(),b.snapshot());
  assert.equal(a.tick,30);assert.equal(a.field.length,d.width*d.height);
  for(const field of Object.values(a.fields)) for(const value of field) assert.ok(Number.isFinite(value)&&value>=0&&value<=4);
 });
 test(`${family}: checkpoint JSON roundtrip preserves interventions and exact future`,()=>{
  const a=createWorld(small(family));a.step(11);a.paint(3,6,3,.7);
  const [key,param]=Object.entries(FAMILIES[family].parameters)[0];a.setParameter(key,Math.min(param.max,param.default+param.step));
  a.step(7);const snapshot=JSON.parse(JSON.stringify(a.snapshot())),b=restoreWorld(snapshot);
  assert.equal(a.hash(),b.hash());a.step(25);b.step(25);assert.equal(a.hash(),b.hash());assert.deepEqual(a.snapshot(),b.snapshot());
 });
 test(`${family}: both boundary modes remain finite over several hundred ticks`,()=>{
  for(const boundary of ['wrap','reflect']) {const w=createWorld(small(family,{boundary}));w.step(160);for(const a of Object.values(w.fields)) for(const v of a) assert.ok(Number.isFinite(v)&&v>=0&&v<=4);}
 });
}

test('Conway blinker has a two-tick period and glider translates in four ticks',()=>{
 const w=createWorld(createExperiment('life',{width:16,height:16,initialization:{kind:'noise',density:0}}));
 for(const y of [7,8,9]) w.fields.cells[y*16+8]=1;
 const before=w.fields.cells.slice();w.step();
 assert.deepEqual([...w.field].map((v,i)=>v?i:-1).filter(i=>i>=0),[8*16+7,8*16+8,8*16+9]);
 w.step();assert.deepEqual(w.field,before);
 const glider=[[1,0],[2,1],[0,2],[1,2],[2,2]],g=createWorld(createExperiment('life',{width:16,height:16,initialization:{kind:'noise',density:0}}));
 for(const [x,y] of glider) g.field[(13+y)*16+13+x]=1;
 g.step(4);const expected=new Float32Array(256);for(const [x,y] of glider) expected[((14+y)%16)*16+((14+x)%16)]=1;
 assert.deepEqual(g.field,expected);
});

test('Life one-step matches an independent totalistic reference at both boundaries',()=>{
 for(const boundary of ['wrap','reflect']) {
  const d=createExperiment('life',{width:16,height:19,boundary,parameters:parseLifeRule('B36/S23')}),w=createWorld(d),source=w.field.slice(),expected=new Float32Array(source.length);
  for(let y=0;y<d.height;y++) for(let x=0;x<d.width;x++) {let neighbours=0;for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++) if(dx||dy) neighbours+=source[index(y+dy,d.height,boundary)*d.width+index(x+dx,d.width,boundary)];const i=y*d.width+x;expected[i]=((source[i]?d.parameters.survivalMask:d.parameters.birthMask)>>neighbours)&1;}
  w.step();assert.deepEqual(w.field,expected);
 }
 assert.equal(formatLifeRule(parseLifeRule('B36/S23')),'B36/S23');assert.throws(()=>parseLifeRule('B9/S23'));
});

test('Cyclic automaton matches independent synchronous successor-count reference',()=>{
 for(const boundary of ['wrap','reflect']) for(const radius of [1,2]) {
  const w=createWorld(createExperiment('cyclic',{width:16,height:17,boundary,parameters:{states:7,threshold:2,radius}})),source=Uint8Array.from(w.field,v=>Math.round(v*6)),expected=new Float32Array(source.length);
  for(let y=0;y<17;y++) for(let x=0;x<16;x++) {const i=y*16+x,target=(source[i]+1)%7;let count=0;for(let dy=-radius;dy<=radius;dy++) for(let dx=-radius;dx<=radius;dx++) if(dx||dy) count+=source[index(y+dy,17,boundary)*16+index(x+dx,16,boundary)]===target?1:0;expected[i]=(count>=2?target:source[i])/6;}
  w.step();assert.deepEqual(w.field,expected);
 }
});

test('Gray–Scott homogeneous rest is invariant, and homogeneous reaction matches the explicit scheme',()=>{
 const w=createWorld(small('gray-scott',{initialization:{kind:'noise',density:0}}));w.step(100);assert.ok(w.fields.u.every(x=>x===1));assert.ok(w.fields.v.every(x=>x===0));
 w.fields.u.fill(.5);w.fields.v.fill(.25);let u=.5,v=.25;const p=w.parameters,micro=Math.ceil(p.dt*Math.max(3,2*(p.diffusionU+1))),dt=p.dt/micro;
 for(let k=0;k<micro;k++) {const reaction=u*v*v;const un=Math.fround(u+dt*(-reaction+p.feed*(1-u))),vn=Math.fround(v+dt*(reaction-(p.feed+p.kill)*v));u=un;v=vn;}
 w.step();for(let i=0;i<w.field.length;i++){approximate(w.fields.u[i],u,1e-7);approximate(w.fields.v[i],v,1e-7);}
});

test('Gray–Scott diffusion anisotropy changes physical propagation direction',()=>{
 const w=createWorld(createExperiment('gray-scott',{width:32,height:32,initialization:{kind:'noise',density:0},parameters:{anisotropy:.8}}));w.paint(16,16,.3,.4);w.step();assert.ok(w.fields.v[16*32+17]>w.fields.v[17*32+16]);
});

test('Gray–Scott noise density is a continuous, meaningful initialization parameter',()=>{
 const a=createWorld(small('gray-scott',{initialization:{kind:'noise',density:.1}})),b=createWorld(small('gray-scott',{initialization:{kind:'noise',density:.2}}));
 for(let i=0;i<a.field.length;i++) approximate(b.field[i],2*a.field[i],1e-7);
});

test('Barkley resting state is invariant and reaction substeps match the equations',()=>{
 const w=createWorld(small('barkley'));w.fields.u.fill(0);w.fields.v.fill(0);w.step(100);assert.ok(w.field.every(v=>v===0));
 w.fields.u.fill(.3);w.fields.v.fill(.1);let u=Math.fround(.3),v=Math.fround(.1);const p=w.parameters,D=p.diffusion/(p.dx*p.dx),micro=Math.ceil(p.dt/Math.min(.2/(4*D),.2*p.epsilon/(1+(1+p.b)/p.a))),dt=p.dt/micro;
 for(let k=0;k<micro;k++){const un=Math.fround(u+dt*u*(1-u)*(u-(v+p.b)/p.a)/p.epsilon),vn=Math.fround(v+dt*(u-v));u=un;v=vn;}
 w.step();for(let i=0;i<w.field.length;i++){approximate(w.fields.u[i],u,1e-7);approximate(w.fields.v[i],v,1e-7);}
});

test('Lenia radial kernel is nonnegative, normalized and preserves homogeneous convolution',()=>{
 for(const boundary of ['wrap','reflect']) {
  const w=createWorld(small('lenia',{boundary}));approximate(w._kernel.weights.reduce((a,b)=>a+b,0),1,1e-12);assert.ok(w._kernel.weights.every(x=>x>0));
  w.fields.mass.fill(.3);w.step();for(const v of w.fields.potential) approximate(v,.3,1e-7);
  const p=w.parameters,a=Math.fround(.3),g=2*Math.exp(-.5*((a-p.mu)/p.sigma)**2)-1,expected=Math.max(0,Math.min(1,a+p.dt*g));for(const v of w.field) approximate(v,expected,1e-7);
 }
});

test('Lenia evolution is translation equivariant on the torus',()=>{
 const a=createWorld(small('lenia')),b=createWorld(small('lenia')),w=a.width,h=a.height,dx=3,dy=5;
 for(let y=0;y<h;y++) for(let x=0;x<w;x++) b.fields.mass[((y+dy)%h)*w+((x+dx)%w)]=a.fields.mass[y*w+x];
 a.step(4);b.step(4);for(let y=0;y<h;y++) for(let x=0;x<w;x++) assert.equal(a.field[y*w+x],b.field[((y+dy)%h)*w+((x+dx)%w)]);
});

test('Hybrid zero-coupling reproduces standalone Gray–Scott chemistry exactly',()=>{
 const a=createWorld(small('gray-scott')),b=createWorld(small('hybrid',{parameters:{agentCount:128,chemicalDeposit:0,chemistrySense:0,trailFeed:0}}));
 a.step(120);b.step(120);assert.deepEqual(a.fields.u,b.fields.u);assert.deepEqual(a.fields.v,b.fields.v);
 const c=createWorld(small('hybrid',{parameters:{agentCount:128,chemicalDeposit:.04,chemistrySense:1,trailFeed:.008}}));c.step(120);assert.notDeepEqual(c.fields.v,a.fields.v);
});

test('Agent field and chemistry dependencies are two-way and independent of visual settings',()=>{
 const a=createWorld(small('hybrid',{parameters:{agentCount:128,chemistrySense:0}})),b=createWorld(small('hybrid',{parameters:{agentCount:128,chemistrySense:2}}));
 a.step(25);b.step(25);assert.notDeepEqual(a.agents.x,b.agents.x);assert.notDeepEqual(a.fields.v,b.fields.v);
 const d=small('physarum'),c=createWorld(d),e=createWorld({...d,render:{palette:'mono',channel:'trail',mode:'gradient',gain:8}});c.step(50);e.step(50);assert.equal(c.hash(),e.hash());
});

test('Checkpoint validation rejects malformed, nonfinite and inconsistent state',()=>{
 const w=createWorld(small('physarum'));w.step(2);const fresh=()=>JSON.parse(JSON.stringify(w.snapshot()));
 for(const mutate of [s=>s.schemaVersion=3,s=>s.tick=-1,s=>s.rngState=2**32,s=>s.fields.trail.pop(),s=>s.fields.trail[0]=NaN,s=>s.agents.x.pop(),s=>s.agents.y[0]=s.definition.height,s=>s.agents.angle[0]=-1,s=>s.parameters.agentCount=Infinity]) {const s=fresh();mutate(s);assert.throws(()=>restoreWorld(s));}
 const life=createWorld(small('life')).snapshot();life.fields.cells[0]=.5;assert.throws(()=>restoreWorld(life));
 const cyclic=createWorld(small('cyclic')).snapshot();cyclic.fields.phase[0]=.123456;assert.throws(()=>restoreWorld(cyclic));
});

test('Public mutations reject nonfinite values and derived channels without damaging state',()=>{
 const w=createWorld(small('lenia')),hash=w.hash();assert.throws(()=>w.paint(4,4,2,1,'potential'));assert.throws(()=>w.paint(NaN,4,2,1));assert.throws(()=>w.setParameter('sigma',0));assert.throws(()=>w.setParameter('typo',1));assert.throws(()=>w.step(-1));assert.throws(()=>w.step(Infinity));assert.equal(w.hash(),hash);
});
