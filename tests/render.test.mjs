import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { colorize, PALETTES } from '../src/render/color.mjs';
import { encodePNG } from '../tools/png.mjs';
const make = () => { const field = Float32Array.from({length:256},(_,i)=>i/255); return {width:16,height:16,field,fields:{a:field},definition:{boundary:'wrap'}}; };
test('visual interpretations preserve all numerical state',()=>{const w=make(), before=w.field.slice();for(const palette of Object.keys(PALETTES))for(const mode of ['scalar','gradient','contour']){const p=colorize(w,{palette,mode});assert.equal(p.length,1024);assert.equal(p[3],255);}assert.deepEqual(w.field,before);});
test('renderer rejects wrong field/buffer and reuses caller storage',()=>{const w=make(),b=new Uint8ClampedArray(1024);assert.equal(colorize(w,{},b),b);assert.throws(()=>colorize(w,{channel:'invalid'}));assert.throws(()=>colorize(w,{},new Uint8ClampedArray(12)));});
test('lossless PNG reconstructs the original pixel values',()=>{const w=make(),pixels=colorize(w),png=encodePNG(16,16,pixels);assert.equal(png.toString('ascii',1,4),'PNG');let offset=8,idat;while(offset<png.length){const length=png.readUInt32BE(offset),name=png.toString('ascii',offset+4,offset+8);if(name==='IDAT')idat=png.subarray(offset+8,offset+8+length);offset+=length+12;}const rows=inflateSync(idat);for(let y=0;y<16;y++){assert.equal(rows[y*65],0);assert.deepEqual(rows.subarray(y*65+1,y*65+65),Buffer.from(pixels.subarray(y*64,y*64+64)));}});
