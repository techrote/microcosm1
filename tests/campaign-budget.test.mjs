import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, stat, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateCampaign, runCampaign } from '../src/discovery/index.mjs';
import { MAX_REPORT_SAMPLES, validateHeadlessCampaign } from '../tools/campaign-budget.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const base = { families: ['life'], seed: 71, width: 16, height: 16, retain: 1 };

test('headless history budget counts the initial sample and a partial final interval', () => {
  assert.equal(MAX_REPORT_SAMPLES, 32768);
  assert.doesNotThrow(() => validateHeadlessCampaign({ ...base, candidates: 2, steps: 16383, sampleEvery: 1 }));
  assert.throws(() => validateHeadlessCampaign({ ...base, candidates: 3, steps: 10922, sampleEvery: 1 }), /32769 metric samples.*metric-sample budget/);
  assert.throws(() => validateHeadlessCampaign({ ...base, candidates: 512, steps: 127, sampleEvery: 2 }), /33280 metric samples.*metric-sample budget/);
  assert.throws(() => validateHeadlessCampaign({ ...base, candidates: 512, steps: 20000, sampleEvery: 1 }), /metric-sample budget/);
  assert.doesNotThrow(() => validateHeadlessCampaign({ ...base, candidates: 512, steps: 20000 }));
  for (const sampleEvery of [0, -1, 1.5, null, 601]) {
    assert.throws(() => validateHeadlessCampaign({ ...base, steps: 600, sampleEvery }), /sampleEvery/);
  }
});

test('headless preflight preserves normalized definitions and complete accepted campaign reports', async () => {
  const input = { ...base, id: 'budget-parity', families: ['life', 'cyclic'], candidates: 4, steps: 18, sampleEvery: 4, strategy: 'latin', retain: 2 };
  const normalized = validateHeadlessCampaign(input);
  assert.deepEqual(normalized, validateCampaign(input));
  assert.deepEqual(await runCampaign(normalized), await runCampaign(input));
});

test('both headless entry points reject dense histories before writing a report', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'microcosm-budget-'));
  try {
    const input = join(directory, 'campaign.json');
    await writeFile(input, JSON.stringify({ ...base, id: 'dense-history', candidates: 2, steps: 16384, sampleEvery: 1 }));
    const cases = [
      ['tools/lab.mjs', ['search', input, '--out', join(directory, 'lab-output')], join(directory, 'lab-output')],
      ['tools/discover.mjs', [input, join(directory, 'report.json')], join(directory, 'report.json')],
    ];
    for (const [tool, args, output] of cases) {
      const result = spawnSync(process.execPath, [join(root, tool), ...args], { cwd: root, encoding: 'utf8', timeout: 10000, maxBuffer: 1024 * 1024 });
      assert.equal(result.error, undefined);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /metric-sample budget/);
      await assert.rejects(stat(output), { code: 'ENOENT' });
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
