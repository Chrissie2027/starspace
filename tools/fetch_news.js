// Holt den aktuellen Stand der Weltstimmung nach data/news.json (Rückfall, wenn die Seite offline ist).  npm run news
import fs from 'node:fs'; import { parsePage, SOURCE } from '../js/news.js';
const r = await fetch(SOURCE, { signal: AbortSignal.timeout(30000) }); if (!r.ok) throw Error(`HTTP ${r.status}`);
const d = parsePage(await r.text()); fs.writeFileSync(new URL('../data/news.json', import.meta.url), JSON.stringify(d));
console.log(`${d.date}: ${d.n} Meldungen bis ${(d.end * 24).toFixed(2)} Uhr UTC, ${d.topics.length} Themen`);
