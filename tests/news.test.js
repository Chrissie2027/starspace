import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as N from '../js/news.js'; import { C, AU } from '../js/math.js';
const d = JSON.parse(fs.readFileSync(new URL('../data/news.json', import.meta.url)));
test('Tagesdaten vollständig, Themen liegen im Tag', () => { assert.equal(d.count.length, 96); assert.equal(d.count.reduce((a, b) => a + b), d.n); assert.ok(d.topics.length && d.topics.every(t => t.t >= 0 && t.t <= d.end + .001)); });
test('24 Stunden Licht = 173 AE, Ankunft = Entfernung / c', () => { const i = { jd: 2461400 }; assert.ok(Math.abs(N.radius(i, 2461401) / AU - 173.1) < .1); assert.equal(N.radius(i, 2461399), 0); const [a, b] = N.arrivals(i, [{ d: C * 172800 }, { d: C * 86400 }]); assert.ok(Math.abs(a.jd - 2461401) < 1e-6 && Math.abs(b.jd - 2461402) < 1e-6); });
test('Farben: Median ist Gold, unverständliche Seite wird abgelehnt', () => { assert.deepEqual(N.toneColor(d, d.scale[1]), d.palette[2][1]); assert.throws(() => N.parsePage('<html>')); });
test('Eigene Nachrichten überstehen Speichern, kaputter Speicher stört nicht', () => {
  const m = {}, s = { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }, i = N.ownItem('<b>Hallo</b>', 'moon', 1798271250000); assert.ok(N.saveOwn(s, [i])); assert.deepEqual(N.loadOwn(s), [i]);
  assert.deepEqual(N.loadOwn({ getItem: () => '{kaputt' }), []); assert.equal(N.saveOwn({ setItem() { throw Error(); } }, [i]), false);
});
