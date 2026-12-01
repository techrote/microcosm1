import http from 'node:http';
import { readFile, stat, realpath } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const project = resolve(fileURLToPath(new URL(import.meta.url.endsWith('/launch.mjs') ? '.' : '..', import.meta.url)));
const args = process.argv.slice(2);
const portArg = args.indexOf('--port'), rootArg = args.indexOf('--root'), hostArg = args.indexOf('--host');
const port = Number(portArg >= 0 ? args[portArg + 1] : process.env.PORT || 4173);
const host = hostArg >= 0 ? args[hostArg + 1] : '127.0.0.1';
const root = await realpath(rootArg >= 0 ? resolve(args[rootArg + 1]) : project);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Port must be 1..65535');
const types = { '.html':'text/html; charset=utf-8', '.mjs':'text/javascript; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8', '.png':'image/png', '.svg':'image/svg+xml', '.ico':'image/x-icon', '.md':'text/plain; charset=utf-8' };
const server = http.createServer(async (req,res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end('Method not allowed'); return; }
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (pathname.split('/').some(p => p.startsWith('.')) || pathname.includes('\\')) throw new Error('Forbidden path');
    let file = resolve(root, '.' + pathname);
    if (file !== root && !file.startsWith(root + sep)) throw new Error('Forbidden path');
    if ((await stat(file)).isDirectory()) file = resolve(file, 'index.html');
    file = await realpath(file);
    if (!file.startsWith(root + sep)) throw new Error('Forbidden path');
    const buffer = await readFile(file);
    res.writeHead(200, {'Content-Type':types[extname(file)] || 'application/octet-stream','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Content-Length':buffer.length});
    res.end(req.method === 'HEAD' ? undefined : buffer);
  } catch (e) { res.writeHead(e.message.startsWith('Forbidden') ? 403 : 404, {'Content-Type':'text/plain'}); res.end('Resource unavailable'); }
});
server.listen(port, host, () => console.log(`MICROCOSM laboratory: http://${host}:${port}\nServing ${root}\nPress Ctrl+C to stop.`));
