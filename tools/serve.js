// Kleiner Dateiserver ohne Abhängigkeiten, nur auf diesem Rechner erreichbar.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), port = +process.env.PORT || 8080;
const T = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', csv: 'text/csv', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', woff2: 'font/woff2' };
http.createServer((q, r) => {
  let p; try { p = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); } catch { r.writeHead(400).end(); return; }
  if (p !== root && !p.startsWith(root + path.sep)) { r.writeHead(403).end(); return; }
  if (p === root || p.endsWith(path.sep)) p = path.join(p, 'index.html');
  fs.readFile(p, (e, b) => e ? r.writeHead(404).end('Nicht gefunden') : r.writeHead(200, { 'Content-Type': T[path.extname(p).slice(1)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }).end(b));
}).listen(port, '127.0.0.1', () => console.log(`Starspace läuft: http://localhost:${port}`));
