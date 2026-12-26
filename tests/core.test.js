import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { registerHooks } from 'node:module';
registerHooks({ resolve: (s, c, n) => s === 'three' ? { url: new URL('../vendor/three.module.min.js', import.meta.url).href, shortCircuit: true } : n(s, c) });
const M = await import('../js/math.js'), K = await import('../js/catalog.js'), { Rig } = await import('../js/camera.js');
const rd = f => JSON.parse(fs.readFileSync(new URL(`../data/${f}`, import.meta.url))), hz = rd('horizons.json');
const cat = K.buildCatalog(hz, rd('named_stars.json')), W = v => M.mul(M.ecl(v.X, v.Y, v.Z), 1e3), off = (a, b) => M.len(M.sub(a, b));
K.updateSolar(cat, M.EPOCH);
test('Erde und Mond stimmen mit JPL-Vektoren überein', () => {
  assert.ok(off(cat.by.earth.pos, W(hz.vectors.earth)) < 2e6, `Erde ${off(cat.by.earth.pos, W(hz.vectors.earth)) / 1e3} km`);
  const m = off(M.sub(cat.by.moon.pos, cat.by.earth.pos), W(hz.vectors.moon)); assert.ok(m < 3e7, `Mond ${m / 1e3} km`);
});
test('Voyager 1 ist mehr als einen Lichttag entfernt', () => assert.ok(off(cat.by.voyager1.pos, cat.by.earth.pos) > M.C * 86400));
test('Kosmologie: Horizont und Weltalter', () => { assert.ok(Math.abs(M.lookback(M.EDGE) / M.YEAR / 1e9 - 13.79) < .06, M.lookback(M.EDGE) / M.YEAR); assert.ok(Math.abs(M.comoving(1) / M.MPC - 3395) < 30, M.comoving(1) / M.MPC); });
test('Himmelsrichtungen: Polarstern über dem Erdnordpol, Andromeda bei l=121 b=-22', () => {
  const p = M.norm(cat.by.sPolaris.pos); assert.ok(M.dot(p, M.radec(0, 90)) > .9998);
  const a = M.norm(cat.by.m31.pos), l = Math.atan2(M.dot(a, M.GY), M.dot(a, M.GX)) / M.D2R, b = Math.asin(M.dot(a, M.GZ)) / M.D2R; assert.ok(Math.abs(l - 121.17) < .1 && Math.abs(b + 21.57) < .1, `${l} ${b}`);
});
test('Reisen über 20 Größenordnungen kommen exakt und ohne Sprünge an', () => {
  const ids = ['earth', 'moon', 'milkyway', 'edge', 'earth', 'm31', 'sProximaCentauri', 'virgo', 'voyager1', 'earth', 'sun'], r = new Rig(); r.set(cat.by.earth, 2e7, [0, .3, 1]); r.update(.016, { d: 1e7 });
  for (const id of ids) {
    const o = cat.by[id], d = o.view || o.r * 4; r.travel(o, d, [.3, .4, .8].map(x => x / .9434)); let n = 0, prev = r.d;
    while (r.trip) { r.update(1 / 60, { d: 1e7 }); assert.ok(r.pos.every(Number.isFinite), id); assert.ok(Math.abs(Math.log(r.d / prev)) < 1.2, `${id}: Sprung ${r.d / prev}`); prev = r.d; assert.ok(++n < 1000); }
    assert.ok(Math.abs(off(r.pos, o.pos) / d - 1) < 1e-3, `${id}: ${off(r.pos, o.pos) / d}`);
  }
});
test('Zahlenformat', () => { assert.equal(M.dist(384400e3), '384.000 km'); assert.equal(M.dur(499), '8,3 Minuten'); assert.equal(M.big(2.5e6), '2,5 Mio.'); });
test('Erde und Wolken drehen beide nach Osten, Wolken nur wenig schneller', () => {
  const h = 1 / 24, [x0, pole] = K.bodyAxes(cat.by.earth, M.EPOCH), [x1] = K.bodyAxes(cat.by.earth, M.EPOCH + h), ground = M.dot(M.cross(x0, x1), pole) / M.D2R;
  assert.ok(ground > 14 && ground < 16, `${ground}`); const c = (K.cloudDrift(M.EPOCH + h) - K.cloudDrift(M.EPOCH)) * 360; assert.ok(c > 0 && c < 1, `${c}`);
});
