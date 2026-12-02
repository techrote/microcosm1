import test from 'node:test';
import assert from 'node:assert/strict';
import { FFTConvolution } from '../src/engine/fft-convolution.mjs';
import { createExperiment, createWorld, restoreWorld } from '../src/engine/index.mjs';
import { leniaPotential } from '../src/engine/cellular.mjs';
import { createSession, replaySession } from '../src/engine/continuity.mjs';
import { validateExperiment as validateGenesis } from './fixtures/genesis-schema.mjs';

const difference = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));

test('FFT matches direct normalized radial convolution on random, uniform, impulse and checker fields', () => {
  for (const [width, height] of [[16, 16], [32, 64], [128, 32]]) for (const radius of [3, 7, 12]) {
    const world = createWorld(createExperiment('lenia', { width, height, parameters: { radius }, seed: 173 }));
    const fft = new FFTConvolution(width, height, world._kernel), actual = new Float32Array(width * height);
    for (const pattern of ['random', 'uniform', 'impulse', 'checker']) {
      for (let i = 0; i < actual.length; i++) world.fields.mass[i] = pattern === 'random' ? world._rng.next()
        : pattern === 'uniform' ? .371 : pattern === 'impulse' ? Number(i === width + 2) : (i % width + Math.floor(i / width)) % 2;
      leniaPotential(world); fft.convolve(world.fields.mass, actual);
      assert.ok(difference(actual, world.fields.potential) <= 6e-8, `${width}×${height}, R${radius}, ${pattern}`);
      assert.ok(actual.every(v => Number.isFinite(v) && v >= 0 && v <= 1));
    }
  }
});

test('FFT kernel orientation agrees with directed taps, including repeated wrapped aliases', () => {
  const width = 16, height = 32, stride = 80;
  const kernel = { stride, offsets: Int32Array.from([1, -stride + 2, stride * 17 + 18]), weights: Float64Array.from([.2, .3, .5]) };
  const source = Float32Array.from({ length: width * height }, (_, i) => (i * 37 % 101) / 101), result = new Float32Array(source.length);
  const fft = new FFTConvolution(width, height, kernel); fft.convolve(source, result);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const at = (dx, dy) => source[((y + dy + 2 * height) % height) * width + (x + dx + 2 * width) % width];
    assert.ok(Math.abs(result[y * width + x] - (.2 * at(1, 0) + .3 * at(2, -1) + .5 * at(18, 17))) <= 6e-8);
  }
});

test('FFT supports in-place output and repeatable cached transforms', () => {
  const world = createWorld(createExperiment('lenia', { width: 32, height: 32 })), fft = new FFTConvolution(32, 32, world._kernel);
  const source = world.fields.mass.slice(), target = new Float32Array(source.length);
  fft.convolve(source, target); const expected = target.slice(); fft.convolve(source, target); assert.deepEqual(target, expected);
  fft.convolve(source, source); assert.deepEqual(source, expected);
});

test('FFT rejects unsupported sizes, invalid kernels and mismatched fields', () => {
  const kernel = { stride: 20, offsets: Int32Array.from([1]), weights: Float64Array.from([1]) };
  for (const size of [0, 15, 17, 1024]) assert.throws(() => new FFTConvolution(size, 32, kernel), /power-of-two/);
  assert.throws(() => new FFTConvolution(32, 32, { ...kernel, weights: [NaN] }), /finite/);
  assert.throws(() => new FFTConvolution(32, 32, { ...kernel, weights: [.8] }), /normalized/);
  assert.throws(() => new FFTConvolution(32, 32, kernel).convolve(new Float32Array(16), new Float32Array(16)), /dimensions/);
});

const numerics = { schemaVersion: 1, convolution: 'fft64-v1' };

test('numerical backend is explicit, bounded and part of state identity', () => {
  for (const family of ['lenia', 'symbiotic-matter']) {
    const definition = createExperiment(family, { width: 32, height: 64 }), direct = createWorld(definition);
    assert.equal(definition.numerics, undefined);
    assert.equal(definition.schemaVersion, 1);
    const accelerated = createWorld({ ...definition, numerics });
    assert.equal(accelerated.definition.schemaVersion, 2);
    for (const key of Object.keys(direct.fields)) accelerated.fields[key].set(direct.fields[key]);
    assert.notEqual(accelerated.hash(), direct.hash(), 'identical arrays still distinguish numerical implementation');
    assert.deepEqual(accelerated.snapshot().definition.numerics, numerics);
  }
  for (const options of [{ width: 48 }, { boundary: 'reflect' }, { family: 'gray-scott' }]) {
    const { family = 'lenia', ...rest } = options;
    assert.throws(() => createExperiment(family, { width: 32, height: 32, numerics, ...rest }), /FFT/);
  }
  for (const invalid of [null, [], {}, { ...numerics, schemaVersion: 2 }, { ...numerics, convolution: 'automatic' }, { ...numerics, silent: true }]) {
    assert.throws(() => createExperiment('lenia', { width: 32, height: 32, numerics: invalid }), /numeric|implementation|numerics/i);
  }
});

test('canonical FFT exports are refused by the retained original GENESIS validator', () => {
  const direct = createExperiment('lenia', { width: 32, height: 32 });
  assert.equal(validateGenesis(direct).schemaVersion, 1);
  const accelerated = createExperiment('lenia', { ...direct, numerics });
  assert.equal(accelerated.schemaVersion, 2);
  assert.throws(() => validateGenesis(accelerated), /Unsupported experiment schemaVersion: 2/);
  assert.throws(() => createExperiment('lenia', { ...direct, schemaVersion: 2 }), /requires an explicit/);
  const saved = createWorld(accelerated).snapshot();
  assert.equal(saved.schemaVersion, 1); assert.equal(saved.definition.schemaVersion, 2);
  assert.equal(restoreWorld(saved).definition.schemaVersion, 2);
});

test('FFT checkpoint and recorded intervention replay retain exact continuation after kernel edits', () => {
  for (const family of ['lenia', 'symbiotic-matter']) {
    const session = createSession(createExperiment(family, { width: 32, height: 64, numerics, seed: 4301 }));
    session.step(41); session.setParameter('radius', 9); session.paint(4, 7, 3, .63); session.step(17);
    if (family === 'symbiotic-matter') session.setParameter('radiusRatio', 2);
    session.step(13);
    const restored = restoreWorld(JSON.parse(JSON.stringify(session.world.snapshot())));
    assert.equal(restored.hash(), session.world.hash());
    assert.equal(replaySession(session.document()).verified, true);
    session.world.step(53); restored.step(53); assert.equal(restored.hash(), session.world.hash());
  }
});

test('FFT batch brushes match sequential authoring and later trajectories', () => {
  for (const family of ['lenia', 'symbiotic-matter']) {
    const definition = createExperiment(family, { width: 32, height: 32, numerics }), batch = createWorld(definition), sequential = createWorld(definition);
    const points = [[0, 3], [7, 11], [31, 19]], channel = family === 'lenia' ? 'mass' : 'b';
    batch.paintBatch(points, 4, .71, channel); for (const [x, y] of points) sequential.paint(x, y, 4, .71, channel);
    assert.equal(batch.hash(), sequential.hash()); batch.step(29); sequential.step(29); assert.equal(batch.hash(), sequential.hash());
  }
});

test('guarded FFT failure restores authority and rebuilds transform caches', () => {
  for (const family of ['lenia', 'symbiotic-matter']) {
    const session = createSession(createExperiment(family, { width: 32, height: 32, numerics })); session.step(23);
    const expected = restoreWorld(session.world.snapshot()), hash = expected.hash();
    const kernel = family === 'lenia' ? session.world._kernel : session.world._symbiotic.a;
    kernel.fft.convolve = (_source, target) => { target[7] = NaN; throw new Error('injected transform failure'); };
    assert.throws(() => session.step(), /last valid state/); assert.equal(session.world.hash(), hash); assert.equal(session.status, 'recovered');
    session.step(31); expected.step(31); assert.equal(session.world.hash(), expected.hash());
  }
});
