// Nachrichten als Lichtwellen. Tagesdaten: Projekt „Weltstimmung“ (GDELT), dort in die Seite eingebettet.
import { C, YEAR } from './math.js';
export const SOURCE = 'https://chrissie2027.github.io/weltstimmung/';
const unixJD = 2440587.5;
export const jdOf = ms => ms / 86400000 + unixJD, msOf = jd => (jd - unixJD) * 86400000;

// Zieht aus der Weltstimmung-Seite nur das, was hier gebraucht wird
export function parsePage(html) {
  const key = 'const DATA = ', i = html.indexOf(key); if (i < 0) throw Error('Weltstimmung: keine Daten gefunden');
  const D = JSON.parse(html.slice(i + key.length, html.indexOf('\n', i)).trim().replace(/;$/, '')), day = D.days[0], v = day.variants.at(-1);   // letzte Auswahl = alle Sprachen
  const raw = Uint8Array.from(atob(day.events), c => c.charCodeAt(0)), dv = new DataView(raw.buffer), size = raw.length / v.n;
  if (size !== 12 || v.count.length !== 96) throw Error('Weltstimmung: Datenformat hat sich geändert');
  return {
    date: day.date, end: day.end, n: v.n, count: v.count, tone: v.tone, scale: v.scale, mood: '', palette: D.palettes[0],
    topics: v.topics.map(t => ({ title: t.title, place: t.place, media: t.media, tone: t.tone, lon: Math.round(dv.getInt16(t.event * 12, true) / 32767 * 180), t: +(dv.getUint16(t.event * 12 + 4, true) / 65535).toFixed(5) })),
  };
}
export const dayStart = d => jdOf(Date.parse(d.date + 'T00:00:00Z'));
export function toneColor(d, tone) {           // wie in Weltstimmung: Gold = Median des Tages
  const [lo, mid, hi] = d.scale, x = Math.max(-1, Math.min(1, tone < mid ? (tone - mid) / (mid - lo) : (tone - mid) / (hi - mid))), p = d.palette;
  for (let i = 1; i < p.length; i++) if (x <= p[i][0]) { const f = (x - p[i - 1][0]) / (p[i][0] - p[i - 1][0]); return p[i][1].map((v, k) => p[i - 1][1][k] * (1 - f) + v * f); }
  return p.at(-1)[1];
}
// Ringe: Viertelstundenmittel liegen eng beieinander, deshalb an ihrer eigenen Spanne gemessen
export function ringColors(d) {
  const s = d.tone.filter((_, i) => d.count[i]).sort((a, b) => a - b), q = f => s[Math.floor((s.length - 1) * f)], w = s.length > 4 ? { ...d, scale: [q(.04) - .01, q(.5), q(.96) + .01] } : d;
  return d.tone.map(t => toneColor(w, t));
}
// Tage zusammenführen: je Datum gewinnt der vollständigere Stand, die letzten fünf bleiben
const usable = d => /^\d{4}-\d\d-\d\d$/.test(d?.date) && [d.count, d.tone].every(a => a?.length === 96) && d.scale?.length === 3 && d.palette?.length > 1 && Array.isArray(d.topics) && d.end > 0;
export function mergeDays(...lists) { const m = new Map(); for (const d of lists.flat()) if (usable(d) && !(m.get(d.date)?.end > d.end)) m.set(d.date, d); return [...m.values()].sort((a, b) => a.date < b.date ? -1 : 1).slice(-5); }
export const todayItems = (d, de = {}) => d.topics.map((t, i) => ({ id: `n${d.date.replaceAll('-', '')}_${i}`, jd: dayStart(d) + t.t, title: de[t.title] || t.title, orig: t.title, sub: `${t.place}, ${t.media} Medien`, color: toneColor(d, t.tone), lon: t.lon })).sort((a, b) => b.jd - a.jd);

const H = (iso, title, sub, dir) => ({ jd: jdOf(Date.parse(iso)), title, sub, dir, color: [.42, .74, 1] });
export const HISTORY = [
  H('2020-03-11T17:00Z', 'Die WHO ruft die Pandemie aus', 'Covid-19'),
  H('2001-09-11T13:00Z', 'Anschläge vom 11. September', 'live im Fernsehen, weltweit'),
  H('1989-11-09T18:00Z', 'Fall der Berliner Mauer', 'Pressekonferenz und Grenzöffnung'),
  H('1974-11-16T17:00Z', 'Arecibo-Botschaft', 'absichtlich gesendet, Richtung Kugelsternhaufen M13', [250.42, 36.46]),
  H('1969-07-21T02:56Z', 'Der erste Schritt auf dem Mond', 'Apollo 11'),
  H('1963-11-22T18:30Z', 'Das Attentat auf John F. Kennedy', 'Sondersendungen im US-Fernsehen'),
  H('1953-06-02T10:00Z', 'Krönung von Elizabeth II.', 'live aus London'),
  H('1952-12-26T19:00Z', 'Die erste Tagesschau', 'Nordwestdeutscher Rundfunk, Hamburg'),
  H('1936-08-01T15:00Z', 'Olympische Spiele in Berlin', 'eine der ersten großen Fernsehübertragungen'),
].map((h, i) => ({ ...h, id: 'h' + i }));

// Überschriften übersetzen: MyMemory, ein freier Dienst ohne Anmeldung. Gesendet wird nur die öffentliche Überschrift.
export async function translate(title) {
  const r = await fetch('https://api.mymemory.translated.net/get?' + new URLSearchParams({ q: title, langpair: 'autodetect|de' }), { signal: AbortSignal.timeout(12000) }), j = await r.json(), t = j.responseData?.translatedText;
  if (!r.ok || +j.responseStatus !== 200 || j.quotaFinished || !t) throw Error(`Übersetzung: ${j.responseStatus || r.status}`);
  return t.replace(/&#39;|&#039;/g, '’').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
}
// Eigene Nachrichten: nur im Browser gespeichert
const KEY = 'starspace.eigene';
export const ownItem = (text, to, ms) => ({ id: 'm' + ms, jd: jdOf(ms), title: text, to, color: [.55, 1, .78] });
export function loadOwn(store) { try { return JSON.parse(store.getItem(KEY) || '[]').filter(m => m && typeof m.text === 'string' && Number.isFinite(m.ms)).map(m => ownItem(m.text, String(m.to), m.ms)); } catch { return []; } }
export function saveOwn(store, items) { try { store.setItem(KEY, JSON.stringify(items.map(i => ({ text: i.title, to: i.to, ms: +i.id.slice(1) })))); return true; } catch { return false; } }

export const radius = (item, jd) => Math.max(0, (jd - item.jd) * 86400 * C);      // Meter
// Stationen auf dem Weg: [{name, d}] → Ankunftszeiten, nach Entfernung sortiert
export const arrivals = (item, stations) => stations.map(s => ({ ...s, jd: item.jd + s.d / C / 86400 })).sort((a, b) => a.d - b.d);
export function when(jd, now) {
  const D = new Date(msOf(jd)), days = (jd - now), y = days * 86400 / YEAR, hm = D.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  if (y > 5000) return `in ${new Intl.NumberFormat('de-DE').format(+y.toPrecision(3))} Jahren`;
  if (Math.abs(y) > .9) return String(D.getFullYear());
  const n = new Date(msOf(now)), same = D.toDateString() === n.toDateString();
  return same ? `${hm} Uhr` : `${D.toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })} ${hm} Uhr`;
}
