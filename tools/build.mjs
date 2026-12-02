import { readAtlas } from './atlas-source.mjs';
import { cp, mkdir, rm, readFile, access, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildOffline } from './offline-bundle.mjs';
const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
for (const name of ['index.html','src/engine/index.mjs','src/ui/app.mjs','atlas/index.json']) await access(resolve(root, name));
const atlas = await readAtlas(root);
if (!Array.isArray(atlas) || atlas.length === 0) throw new Error('Atlas must contain specimens');
const destination = resolve(root, 'dist');
await rm(destination, { recursive: true, force: true }); await mkdir(destination);
for (const name of ['index.html','src','styles','atlas']) await cp(resolve(root,name), resolve(destination,name), { recursive:true });
try { await cp(resolve(root,'favicon.svg'), resolve(destination,'favicon.svg')); } catch {}
await cp(resolve(root,'tools/serve.mjs'), resolve(destination,'launch.mjs'));
await writeFile(resolve(destination,'Start-MICROCOSM.cmd'), '@echo off\r\ncd /d "%~dp0"\r\nnode launch.mjs\r\npause\r\n');
const offline = await buildOffline(root, destination);
await writeFile(resolve(destination,'START-HERE.txt'), `MICROCOSM computational phenomena laboratory\n\nQUICKEST START: open MICROCOSM.html in a modern Chromium or Firefox browser.\nThis self-contained edition includes all ${atlas.length} Atlas worlds and six captured field patterns and works without Node.js, a server or a network connection.\n\nALTERNATIVE LOCAL SERVER: requires Node.js 22 or newer, with no package installation.\nWindows: double-click Start-MICROCOSM.cmd.\nOther systems: run node launch.mjs in this folder.\nOpen http://127.0.0.1:4173 in your browser. Keep the terminal open.\nUse this route if your browser restricts local file scripting or Blob workers.\n\nThe application uses only local CPU computation and contains its Atlas.\nRecord > Export exact checkpoint preserves interactive changes.\nRecord > Export definition saves current rules and seed for a fresh experiment.\n`);
console.log(`Built browser laboratory with ${atlas.length} atlas specimens in dist/.\nSelf-contained MICROCOSM.html: ${offline.bytes} bytes.\nNo external runtime dependencies required.`);
