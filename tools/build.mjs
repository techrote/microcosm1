import { cp, mkdir, rm, readFile, access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
for (const name of ['index.html','src/engine/index.mjs','src/ui/app.mjs','atlas/index.json']) await access(resolve(root, name));
const atlas = JSON.parse(await readFile(resolve(root, 'atlas/index.json'), 'utf8'));
if (!Array.isArray(atlas) || atlas.length === 0) throw new Error('Atlas must contain specimens');
const destination = resolve(root, 'dist');
await rm(destination, { recursive: true, force: true }); await mkdir(destination);
for (const name of ['index.html','src','styles','atlas']) await cp(resolve(root,name), resolve(destination,name), { recursive:true });
try { await cp(resolve(root,'favicon.svg'), resolve(destination,'favicon.svg')); } catch {}
console.log(`Built static browser laboratory with ${atlas.length} atlas specimens in dist/.\nNo compilation or external runtime dependencies required.`);
