import { cp, mkdir, rm, readFile, access, writeFile } from 'node:fs/promises';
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
await cp(resolve(root,'tools/serve.mjs'), resolve(destination,'launch.mjs'));
await writeFile(resolve(destination,'Start-MICROCOSM.cmd'), '@echo off\r\ncd /d "%~dp0"\r\nnode launch.mjs\r\npause\r\n');
await writeFile(resolve(destination,'START-HERE.txt'), 'MICROCOSM computational phenomena laboratory\n\nRequires Node.js 22 or newer. No package installation is needed for this bundle.\nWindows: double-click Start-MICROCOSM.cmd.\nOther systems: run node launch.mjs in this folder.\nOpen http://127.0.0.1:4173 in your browser. Keep the terminal open.\n\nThe application uses only local CPU computation and contains its Atlas.\nRecord > Export exact checkpoint preserves interactive changes.\nRecord > Export definition saves current rules and seed for a fresh experiment.\n');
console.log(`Built static browser laboratory with ${atlas.length} atlas specimens in dist/.\nNo compilation or external runtime dependencies required.`);
