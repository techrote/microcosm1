#!/usr/bin/env node
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createWorld } from '../src/engine/index.mjs';
import { colorize } from '../src/render/color.mjs';
import { encodePNG } from './png.mjs';
const input=resolve(process.argv[2]||'atlas/index.json'),out=resolve(process.argv[3]||'atlas/thumbnails');
const entries=JSON.parse(await readFile(input,'utf8'));await mkdir(out,{recursive:true});
const manifest=[];
for(const definition of entries){const w=createWorld(definition);w.step(definition.steps);const file=definition.id+'.png';await writeFile(resolve(out,file),encodePNG(w.width,w.height,colorize(w,definition.render),2));manifest.push({id:definition.id,name:definition.name,family:definition.family,tick:w.tick,hash:w.hash(),file});console.log(definition.id,w.tick,w.hash());}
await writeFile(resolve(out,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
