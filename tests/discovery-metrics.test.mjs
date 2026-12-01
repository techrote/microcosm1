import test from 'node:test';
import assert from 'node:assert/strict';
import {measureWorld, featureVector, featureDistance, interestScore, classifyMetrics} from '../src/discovery/metrics.mjs';
import {randomStream, shuffle} from '../src/discovery/random.mjs';
const world = (data, width, boundary='reflect') => ({field:Float32Array.from(data),width,height:data.length/width,definition:{boundary}});
test('constant and empty fields have no structure or entropy', () => {
  const m=measureWorld(world(Array(64).fill(0),8));
  assert.equal(m.mean,0);assert.equal(m.components,0);assert.equal(m.entropy,0);assert.equal(m.bounded,1);assert.equal(interestScore(m),0);assert.equal(classifyMetrics(m),'extinct');
});
test('disconnected topology and periodic boundary merges are measured correctly', () => {
  const cells=[1,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0];
  assert.equal(measureWorld(world(cells,4,'reflect')).components,2);
  const m=measureWorld(world(cells,4,'wrap')); assert.equal(m.components,1);assert.equal(m.largestComponent,2);assert.equal(m.occupancy,0.125);
});
test('checkerboard exact population, variance and adjacency measures', () => {
  const a=Array.from({length:64},(_,i)=>((i%8)+Math.floor(i/8))%2);
  const m=measureWorld(world(a,8,'wrap'),Float32Array.from(a.map(v=>1-v)));
  assert.equal(m.mean,0.5);assert.equal(m.variance,0.25);assert.equal(m.activity,1);assert.equal(m.edgeDensity,1);assert.equal(m.spatialCorrelation,-1);assert.equal(m.components,32);assert.ok(Math.abs(m.entropy-0.2)<1e-10);
});
test('nonfinite states fail boundedness and cannot earn quality', () => {
  const m=measureWorld(world([0,NaN,1,Infinity],2)); assert.equal(m.nonFinite,2);assert.equal(m.bounded,0);assert.equal(interestScore(m),0);
});
test('feature distances symmetric and zero for identical descriptors',()=>{
  const f=featureVector(measureWorld(world([0,1,0,1],2))); assert.equal(featureDistance(f,f),0);assert.equal(featureDistance(f,f.map(v=>1-v)),featureDistance(f.map(v=>1-v),f));
});
test('generation random streams and Latin permutations reproducible',()=>{
  const a=randomStream(19),b=randomStream(19);for(let i=0;i<100;i++)assert.equal(a(),b());
  const p=shuffle([0,1,2,3,4,5,6,7],randomStream(44));assert.deepEqual([...p].sort((a,b)=>a-b),[0,1,2,3,4,5,6,7]);
});
