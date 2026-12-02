import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runQualityDiversity, archiveDefinitions } from '../src/discovery/quality-diversity.mjs';

const usage = `MICROCOSM family-stratified quality-diversity search
  node tools/qd-discover.mjs CONFIG.json OUTPUT.json [--max-evaluations N] [--stop-file PATH]
  node tools/qd-discover.mjs --resume CHECKPOINT.json [OUTPUT.json]
  node tools/qd-discover.mjs --export CHECKPOINT.json ATLAS.json

SIGINT/SIGTERM request a bounded stop and save the in-progress candidate.
The optional stop file requests the same bounded stop on any platform.
Every sixteenth completed candidate is saved atomically during the campaign.
Both the search RNG and numerical continuations are versioned and reproducible.
`;

async function atomicJSON(destination, value) {
  await fs.mkdir(path.dirname(path.resolve(destination)), { recursive: true });
  const temporary = `${destination}.pending-${process.pid}`;
  await fs.writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`);
  await fs.rename(temporary, destination);
}

export async function main(args = process.argv.slice(2)) {
  if (!args.length || args.includes('--help')) { process.stdout.write(usage); return; }
  if (args[0] === '--export') {
    if (args.length !== 3) throw new Error('Export requires a checkpoint and destination.');
    const archive = JSON.parse(await fs.readFile(args[1], 'utf8'));
    await atomicJSON(args[2], { schemaVersion: 1, campaign: archive.config.id, specimens: archiveDefinitions(archive) });
    return;
  }
  const resume = args[0] === '--resume';
  if (resume) args = args.slice(1);
  const source = args[0], destination = args[1] && !args[1].startsWith('--') ? args[1] : resume ? source : null;
  if (!source || !destination) throw new Error('A configuration and output path are required.');
  const maxIndex = args.indexOf('--max-evaluations');
  const maxEvaluations = maxIndex < 0 ? undefined : Number(args[maxIndex + 1]);
  const stopIndex = args.indexOf('--stop-file'), stopFile = stopIndex < 0 ? null : args[stopIndex + 1];
  if (stopIndex >= 0 && (!stopFile || stopFile.startsWith('--'))) throw new Error('--stop-file requires a path.');
  const input = JSON.parse(await fs.readFile(source, 'utf8'));
  if (resume && input.schema !== 'microcosm/quality-diversity') throw new Error('Resume needs a quality-diversity checkpoint.');
  let stop = false;
  const requestStop = () => { stop = true; process.stderr.write('Stopping after the current bounded numerical batch…\n'); };
  process.on('SIGINT', requestStop); process.on('SIGTERM', requestStop);
  try {
    const result = await runQualityDiversity(input, { maxEvaluations, checkpointEvery: 16, shouldStop: () => stop || Boolean(stopFile && existsSync(stopFile)),
      onCheckpoint: state => atomicJSON(destination, state),
      onProgress: progress => { if (progress.candidate) process.stderr.write(`${progress.completed}/${progress.total} ${progress.candidate.definition.family} ${progress.candidate.status} ${progress.archiveCells} occupied cells\n`); } });
    await atomicJSON(destination, result);
    process.stdout.write(`${JSON.stringify({ status: result.status, output: destination, ...result.summary }, null, 2)}\n`);
  } finally { process.off('SIGINT', requestStop); process.off('SIGTERM', requestStop); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(error => { process.stderr.write(`${error.message}\n`); process.exitCode = 1; });
