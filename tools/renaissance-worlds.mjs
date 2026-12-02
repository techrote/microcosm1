#!/usr/bin/env node
/** Reproduce the additive Renaissance Atlas and retain actual numerical imagery. */
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cpus, platform } from 'node:os';
import { performance } from 'node:perf_hooks';
import { execFileSync } from 'node:child_process';
import { createExperiment, createWorld, restoreWorld } from '../src/engine/index.mjs';
import { measureWorld } from '../src/discovery/metrics.mjs';
import { measureRenaissance } from '../src/engine/renaissance-metrics.mjs';
import { colorize } from '../src/render/color.mjs';
import { encodePNG } from './png.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url))), args = process.argv.slice(2);
const value = (key, fallback) => args.includes(key) ? args[args.indexOf(key) + 1] : fallback;
const out = resolve(value('--out', resolve(root, 'evidence/renaissance-worlds')));
const record = args.includes('--record'), long = args.includes('--long');
const presets = [
  ['phase-ocean', 'phase-ocean', 'Phase Ocean', 'A coherent phase landscape retains a signed vortex pair. Inspect phase, local coherence and instantaneous frequency separately.',
    { coupling: 1.8, heterogeneity: .12, phaseLag: .2 }, 'dipole', 800, 'phase', 'phase', 1],
  ['temporal-shoals', 'phase-ocean', 'Temporal Shoals', 'Phase lag and disordered intrinsic frequencies produce irregular moving phase regions. Finite-time coherence is measured; rigorous chaos and chimera states are not asserted.',
    { coupling: 2.2, heterogeneity: .24, phaseLag: 1.1 }, 'noise', 1000, 'phase', 'phase', 1],
  ['chemical-weather', 'chemical-weather', 'Chemical Weather', 'Fast chemical fronts consume a slower coarse resource landscape. Local resource availability feeds back into chemistry; the organization channel shows block activity.',
    { feed: .034, kill: .06, feedback: .04, recharge: .003, uptake: .05, blockSize: 8 }, 'spots', 1800, 'v', 'lagoon', 2.5],
  ['resource-fronts', 'chemical-weather', 'Resource Fronts', 'Directional chemical growth couples to a larger environmental scale. Resource depletion alters the front rather than merely changing its colour.',
    { feed: .045, kill: .061, feedback: .028, recharge: .003, uptake: .04, blockSize: 16, anisotropy: .6 }, 'stripes', 1400, 'v', 'ember', 2.7],
  ['symbiotic-delta', 'symbiotic-matter', 'Symbiotic Delta', 'Two continuous cellular populations form interacting territories while drawing on shared local resource. The resource budget charges every positive growth increment.',
    { mu: .2, muB: .22, crossCoupling: .12, resourceCost: .25, recharge: .005, competition: .08 }, 'territories', 500, 'a', 'lagoon', 1],
  ['morphogenic-garden', 'symbiotic-matter', 'Morphogenic Garden', 'Seeded alternating cellular patches develop nonlocal morphology. Positive growth is resource-limited; retained structure is not a claim of autonomous organisms.',
    { radius: 8, radiusRatio: 1.25, mu: .2, muB: .18, sigmaB: .055, crossCoupling: .08, competition: .04, resourceCost: .3, recharge: .005 }, 'lattice', 500, 'a', 'mineral', 1],
  ['excitable-archipelago', 'memory-excitable', 'Excitable Archipelago', 'Authored inhibitory islands and newly written memory shape wave propagation. Disabling memory feedback supplies the causal control.',
    { memoryFeedback: .15, memoryRate: .12, memoryDecay: .003 }, 'archipelago', 700, 'u', 'ember', 1],
  ['memory-field', 'memory-excitable', 'Memory Field', 'Excitation leaves a slow spatial record that gently facilitates later activity. Inspect memory alongside activation to distinguish historical structure from a current wave.',
    { memoryFeedback: -.015, memoryRate: .18, memoryDecay: .002, memoryDiffusion: .02 }, 'spiral', 1100, 'u', 'mineral', 1],
  ['living-labyrinth', 'foraging-garden', 'Living Labyrinth', 'Foragers navigate authored walls, consume finite nutrients and reinforce trails in proportion to feeding. Remove a wall, remove supply or ablate nutrient sensing to inspect causal responses.',
    { agentCount: 2400, foodTrail: 1.2, deposit: .04, nutrientSense: .7, trailSense: 1.5, mobilityDependence: .3, recharge: .02, decay: .02 }, 'labyrinth', 1000, 'trail', 'lagoon', 1],
  ['nutrient-archipelago', 'foraging-garden', 'Nutrient Archipelago', 'A source-bound feeding control: the collective gathers around three replenishing resource islands and forms dense local trail clusters. Compare these clusters with the search-discovered Resource Braid and Parallel Gatherers.',
    { agentCount: 2800, foodTrail: 1.6, deposit: .006, consumption: .04, nutrientSense: 1.6, trailSense: 1.2, mobilityDependence: .7, recharge: .02 }, 'islands', 900, 'trail', 'ember', 1],
];

let atlas;
if (record) atlas = presets.map(([id, family, name, description, parameters, kind, steps, channel, palette, gain], index) => createExperiment(family, {
  id, name, description, width: 128, height: 128, seed: 7123 + index * 17, parameters,
  initialization: { kind, density: .28 }, steps, render: { channel, palette, gain,
    mode: family === 'symbiotic-matter' || family === 'foraging-garden' ? 'composite' : 'scalar',
    ...(family === 'symbiotic-matter' ? { channels: ['a', 'b', 'resource'] } : family === 'foraging-garden' ? { channels: ['resource', 'trail', 'activity'] } : {}) },
  tags: ['renaissance', family, 'candidate'], curation: {
    disposition: ['excitable-archipelago', 'nutrient-archipelago'].includes(id) ? 'LAB' : id === 'resource-fronts' ? 'CANDIDATE' : 'PROMOTE',
    basis: id === 'excitable-archipelago' ? 'Useful inhibitory-memory transient; excitation eventually extinguishes, so it is not a persistent autonomous oscillator.'
      : id === 'nutrient-archipelago' ? 'Resource-sensitive source-bound feeding clusters, retained as the useful negative control for claims of spatial trail networks.'
      : id === 'resource-fronts' ? 'Qualified coarse-feedback and directional-pattern control; late evolution is weak and substantially aligned.'
      : 'Visually inspected, causally qualified computational specimen retained for owner evaluation; this disposition does not admit it to mainline.' },
  provenance: { kind: 'constructed-reference', mission: 'EMERGENCE-AND-MORPHOGENESIS-RENAISSANCE-001', modelRevision: '1', algorithm: 'CPU Float32 reference', sources: family === 'phase-ocean' ? ['https://arxiv.org/abs/1512.02335'] : family === 'symbiotic-matter' ? ['https://arxiv.org/abs/2005.03742'] : [] },
}));
else atlas = JSON.parse(await readFile(resolve(root, 'atlas/renaissance.json'), 'utf8'));
if (record) {
  const discovered = JSON.parse(await readFile(resolve(root, 'atlas/renaissance-discovery.json'), 'utf8'));
  for (const definition of discovered) atlas.push(createExperiment(definition.family, definition));
}
await mkdir(resolve(out, 'frames'), { recursive: true }); await mkdir(resolve(out, 'checkpoints'), { recursive: true });
if (record) await mkdir(resolve(root, 'atlas/thumbnails'), { recursive: true });
let sourceCommit = 'unavailable'; try { sourceCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(); } catch {}
const sourceFiles = {};
for (const file of (await readdir(resolve(root, 'src/engine'))).filter(x => x.endsWith('.mjs') && x !== 'continuity.mjs').sort()) sourceFiles[`src/engine/${file}`] = createHash('sha256').update(await readFile(resolve(root, 'src/engine', file))).digest('hex');
const results = [], started = performance.now();
for (const definition of atlas) {
  const world = createWorld(definition), observations = [], ticks = [...new Set([0, Math.floor(definition.steps / 3), Math.floor(2 * definition.steps / 3), definition.steps, ...(long ? [definition.steps + 2000, definition.steps + 5000] : [])])];
  let previous = null, observedHash = null, ms = 0;
  for (const tick of ticks) {
    const t = performance.now(); world.step(tick - world.tick); ms += performance.now() - t;
    const metrics = { ...measureWorld(world, previous), ...measureRenaissance(world, previous) }; previous = world.field.slice();
    const hash = world.hash(), channels = tick === definition.steps ? Object.keys(world.fields) : [definition.render.channel];
    for (const channel of channels) {
      const image = colorize(world, { ...definition.render, channel, mode: channel === definition.render.channel ? definition.render.mode : 'scalar', gain: channel === definition.render.channel ? definition.render.gain : channel === 'v' ? 2.5 : 1 });
      await writeFile(resolve(out, 'frames', `${definition.id}-${tick}-${channel}.png`), encodePNG(world.width, world.height, image, 3));
    }
    observations.push({ tick, hash, metrics, sampleLag: observations.length ? tick - observations.at(-1).tick : 0 });
    if (tick === definition.steps) {
      observedHash = hash;
      if (definition.provenance.sourceObservationHash && definition.provenance.sourceObservationHash !== hash) throw new Error(`Discovered source changed: ${definition.id}`);
      const checkpoint = world.snapshot(), restored = restoreWorld(JSON.parse(JSON.stringify(checkpoint))), direct = restoreWorld(checkpoint);
      restored.step(71); direct.step(71); if (restored.hash() !== direct.hash()) throw new Error(`Continuation mismatch: ${definition.id}`);
      await writeFile(resolve(out, 'checkpoints', `${definition.id}.json`), JSON.stringify(checkpoint) + '\n');
      if (record) await writeFile(resolve(root, 'atlas/thumbnails', `${definition.id}.png`), encodePNG(world.width, world.height, colorize(world, definition.render), 2));
      if (record) { definition.provenance.stateHash = hash; definition.observation = { tick, stateHash: hash, metrics }; }
      else if (definition.provenance.stateHash !== hash) throw new Error(`Recorded hash mismatch: ${definition.id}: ${hash}`);
    }
  }
  results.push({ id: definition.id, family: definition.family, observationHash: observedHash, continuationTicks: 71, simulationMs: ms, observations });
  console.log(`${definition.id}: ${observedHash} · ${world.tick} ticks · ${ms.toFixed(1)} ms`);
}
if (record) await writeFile(resolve(root, 'atlas/renaissance.json'), JSON.stringify(atlas, null, 2) + '\n');
const report = { schemaVersion: 1, mission: 'EMERGENCE-AND-MORPHOGENESIS-RENAISSANCE-001', sourceCommit, sourceFiles, record, long,
  environment: { node: process.version, platform: platform(), cpu: cpus()[0]?.model, logicalCPUs: cpus().length }, elapsedMs: performance.now() - started, pass: true, results,
  scope: 'Constructed numerical experiments; images come directly from evolved state. Same-runtime continuation is exact. Finite trajectories do not establish general stability, autonomous life or cross-runtime bit identity.' };
await writeFile(resolve(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
console.log(`PASS ${results.length} worlds · ${out}`);
