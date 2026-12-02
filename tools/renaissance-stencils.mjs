#!/usr/bin/env node
/** Capture reusable field arrangements from qualified, actual Atlas states. */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createWorld, restoreWorld, FAMILIES } from '../src/engine/index.mjs';
import { captureStencil, transformStencil, stampStencil, serializeStencil } from '../src/engine/stencils.mjs';
import { colorize } from '../src/render/color.mjs';
import { encodePNG } from './png.mjs';

const atlas = [...JSON.parse(await readFile('atlas/index.json', 'utf8')), ...JSON.parse(await readFile('atlas/renaissance.json', 'utf8'))];
const out = resolve('atlas/stencils'), evidence = resolve('evidence/renaissance-stencils');
await mkdir(out, { recursive: true }); await mkdir(evidence, { recursive: true });
const specifications = [
  ['phase-ocean', 'Vortex and intrinsic-frequency patch', { x: 24, y: 48, width: 32, height: 32 }],
  ['chemical-weather', 'Chemical front and coarse-resource patch', { x: 43, y: 51, width: 32, height: 24 }],
  ['symbiotic-delta', 'Two-population cellular patch', { x: 32, y: 48, width: 32, height: 32 }],
  ['memory-field', 'Excitation and developmental memory patch', { x: 80, y: 32, width: 32, height: 32 }],
  ['living-labyrinth', 'Obstacle and nutrient landscape patch', { x: 48, y: 32, width: 32, height: 32 }],
  ['ivory-labyrinth', 'Continuous cellular seed patch', { x: 16, y: 16, width: 24, height: 24 }],
];
const collection = { schema: 'microcosm/stencil-collection', schemaVersion: 1, entries: [],
  scope: 'Explicitly authored copies of writable fields. Importing a stencil neither clones agents nor copies source solver parameters. These examples are arrangements for experimentation, not reproduction mechanisms.' };
for (const [id, name, region] of specifications) {
  const definition = atlas.find(item => item.id === id); if (!definition) throw new Error(`Missing stencil source ${id}`);
  let world;
  try { world = restoreWorld(JSON.parse(await readFile(`evidence/renaissance-worlds/checkpoints/${id}.json`, 'utf8'))); }
  catch (error) { if (error.code !== 'ENOENT') throw error; world = createWorld(definition); world.step(definition.steps); }
  const expected = definition.provenance.stateHash ?? definition.provenance.hash ?? definition.observation?.stateHash;
  if (!expected || world.hash() !== expected) throw new Error(`Stencil source fingerprint changed for ${id}`);
  const stencil = captureStencil(world, { ...region, name,
    description: `Captured from ${definition.name} at tick ${world.tick}. Source identity and parameters are provenance only; the receiving world's rules stay in effect.` });
  const serialized = serializeStencil(stencil), file = `${id}.stencil.json`;
  await writeFile(resolve(out, file), serialized + '\n');
  const fields = Object.fromEntries(FAMILIES[stencil.family].channels.map(channel => [channel, Float32Array.from(stencil.fields[channel] ?? new Array(stencil.width * stencil.height).fill(0))]));
  const view = { width: stencil.width, height: stencil.height, definition, fields, field: fields[FAMILIES[stencil.family].defaultChannel] };
  const render = { ...definition.render, ...(stencil.family === 'foraging-garden' ? { channels: ['resource', 'trail', 'barrier'] } : {}) };
  await writeFile(resolve(out, `${id}.png`), encodePNG(stencil.width, stencil.height, colorize(view, render), 6));
  const transform = { quarterTurns: 1, flipX: true }, destination = { x: 4, y: 4 };
  const demonstration = restoreWorld(world.snapshot()), transformed = transformStencil(stencil, transform);
  const result = stampStencil(demonstration, transformed, destination), stampedHash = demonstration.hash();
  await writeFile(resolve(evidence, `${id}-stamped.png`), encodePNG(demonstration.width, demonstration.height, colorize(demonstration, definition.render), 2));
  const resumed = restoreWorld(JSON.parse(JSON.stringify(demonstration.snapshot())));
  demonstration.step(120); resumed.step(120);
  if (demonstration.hash() !== resumed.hash()) throw new Error(`Stencil continuation failed for ${id}`);
  await writeFile(resolve(evidence, `${id}-continued.png`), encodePNG(demonstration.width, demonstration.height, colorize(demonstration, definition.render), 2));
  collection.entries.push({ id, name, family: stencil.family, width: stencil.width, height: stencil.height, channels: stencil.channels,
    file, preview: `${id}.png`, utf8Bytes: new TextEncoder().encode(serialized + '\n').length, sourceHash: world.hash(), sourceTick: world.tick,
    demonstration: { sourceDefinition: definition, transform, destination, result, stampedHash, continuedTicks: 120, continuedHash: demonstration.hash(), exactContinuation: true } });
  console.log(`${id}: ${stencil.width}×${stencil.height}, ${stencil.channels.join('/')}, ${result.changedCells} changed sites, exact continuation`);
}
await writeFile(resolve(out, 'index.json'), JSON.stringify(collection, null, 2) + '\n');
await writeFile(resolve(evidence, 'report.json'), JSON.stringify(collection, null, 2) + '\n');
