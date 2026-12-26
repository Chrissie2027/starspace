// Holt den aktuellen Tag der Weltstimmung nach data/news.json und behält die letzten fünf Tage.  npm run news
import fs from 'node:fs'; import { parsePage, mergeDays, SOURCE } from '../js/news.js';
const file = new URL('../data/news.json', import.meta.url), old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : [];
const r = await fetch(SOURCE, { signal: AbortSignal.timeout(30000) }); if (!r.ok) throw Error(`HTTP ${r.status}`);
const days = mergeDays(old, [parsePage(await r.text())]); fs.writeFileSync(file, JSON.stringify(days));
for (const d of days) console.log(`${d.date}: ${d.n} Meldungen bis ${(d.end * 24).toFixed(2)} Uhr UTC, ${d.topics.length} Themen`);
