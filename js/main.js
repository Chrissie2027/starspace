import { AU, LY, PC, KPC, MPC, C, EDGE, GC, GZ, YEAR, add, sub, mul, mad, len, norm, dot, cross, clamp, smooth, big, num, dist, dur, lookback } from './math.js';
import { buildCatalog, updateSolar } from './catalog.js';
import { Universe } from './render.js';
import { Rig } from './camera.js';
import { STOPS } from './tour.js';

const $ = id => document.getElementById(id), B = document.body, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const nowJD = () => Date.now() / 86400000 + 2440587.5;
let jd = nowJD(), rate = 1, cat, uni, rig, sel = null, ready = false, clock = 0, stop = -1, stopT = 0, sliding = false, bytes = 0, hideOrb = false;

// ---------- Laden ----------
const say = s => { $('load').textContent = s; };
async function text(url) {
  const r = await fetch(url); if (!r.ok) throw Error(`${url}: ${r.status}`);
  if (!r.body) return r.text();
  const rd = r.body.getReader(), td = new TextDecoder(); let s = '';
  for (;;) { const { done, value } = await rd.read(); if (done) break; bytes += value.length; s += td.decode(value, { stream: true }); if (!ready) say(`Lade Kataloge, ${num(bytes / 1e6, 2)} MB empfangen`); }
  return s + td.decode();
}
const csv = async u => (await text(u)).trim().split('\n').map(l => l.split(',').map(Number));

async function boot() {
  const [hz, stars] = await Promise.all([text('data/horizons.json'), text('data/named_stars.json')]);
  cat = buildCatalog(JSON.parse(hz), JSON.parse(stars)); updateSolar(cat, jd);
  cat.by.radio.r = (jd - 2428382) / 365.25 * LY;                    // seit August 1936
  rig = new Rig(); uni = new Universe($('view'), cat); resize(); addEventListener('resize', resize);
  const T = (n, f) => uni.load(n, f).then(t => { uni.setTextures(); return t; });
  await Promise.all([T('earth_day', 'earth_day.jpg'), T('earth_clouds', 'earth_clouds.jpg'), T('earth_night', 'earth_night.jpg'), T('sun', 'sun.jpg'), T('moon', 'moon.jpg')]);
  introView(); uiSetup(); requestAnimationFrame(loop);
  const jobs = [csv('data/stars.csv').then(r => uni.addStars(r)), T('sky', 'milkyway_sky.jpg'), T('mw', 'milkyway_top.jpg').then(t => uni.addMilkyWay(t)),
    csv('data/galaxies.csv').then(r => uni.addGalaxies(r)), csv('data/sdss.csv').then(r => uni.addDeep(r)), csv('data/asteroids.csv').then(r => uni.addAsteroids(r)), T('cmb', 'cmb.jpg'), T('saturn_ring', 'saturn_ring.png'),
    ...'mercury venus mars jupiter saturn uranus neptune'.split(' ').map(n => T(n, n + '.jpg'))];
  const bad = (await Promise.allSettled(jobs)).filter(r => r.status === 'rejected'); ready = true; $('start').disabled = $('free').disabled = false;
  say(bad.length ? `${bad.length} Datei(en) fehlen, der Rest funktioniert.` : ''); bad.forEach(b => console.error(b.reason)); B.dataset.ready = 1;
}
function resize() { uni.resize(innerWidth, innerHeight); }

// ---------- Blickrichtungen ----------
const rotY = (v, a) => [v[0] * Math.cos(a) + v[2] * Math.sin(a), v[1], -v[0] * Math.sin(a) + v[2] * Math.cos(a)];
const sunny = (o, deg = 40, up = .22) => { const s = norm(mul(o.pos, -1)), r = rotY(s, deg * Math.PI / 180); return norm([r[0], r[1] + up, r[2]]); };
function introView() {
  const e = cat.by.earth, dir = sunny(e, 58), w = innerWidth > 800; rig.set(e, w ? 2.3e7 : 3.6e7, dir); rig.shift = 1;
}
function viewOf(o, s) {
  if (s?.dir) return norm(s.dir);
  if (s?.toward) { const v = norm(sub(o.pos, cat.by[s.toward].pos)); return norm(add(rotY(v, .28), [0, .14, 0])); }
  if (s?.away) return norm(add(norm(mul(o.pos, -1)), mul(norm(cross(o.pos, [0, 1, 0])), s.away)));
  if (o.id === 'milkyway') return STOPS.find(x => x.o === 'milkyway').dir;
  if (o.solar && o.id !== 'sun') return o.probe && o.id !== 'jwst' ? viewOf(o, { toward: 'sun' }) : sunny(o, s?.sunny ?? 40, s?.lift);
  return null;
}
const viewDist = o => Math.max(1, .95 * innerHeight / innerWidth) * (o.view || (o.ring ? o.r * 6.5 : o.star || o.id === 'sun' ? o.r * 9 : o.r * 4.5));
function go(id, s) {
  const o = cat.by[id]; if (!o) return; sel = o; B.classList.remove('intro'); rig.shift = 0;
  rig.travel(o, s?.d || viewDist(o), viewOf(o, s), calm); mode(); if (!s) { endTour(); card(true); } $('view').focus({ preventScroll: true });
}

// ---------- Tour ----------
function tour(i) {
  stop = clamp(i, 0, STOPS.length - 1); stopT = 0; $('hint').hidden = true; const s = STOPS[stop]; B.classList.add('touring'); $('tour').hidden = false;
  $('tHead').textContent = s.h; $('tText').textContent = s.t; $('tPrev').disabled = !stop; $('tNext').textContent = stop === STOPS.length - 1 ? 'Selbst fliegen' : 'Weiter';
  $('tProg').innerHTML = STOPS.map((_, k) => `<i class="${k <= stop ? 'on' : ''}"></i>`).join('');
  if (s.rate === 1) jd = nowJD(); setRate(s.rate); go(s.o, s);
}
function endTour() { if (stop < 0) return; stop = -1; B.classList.remove('touring'); $('tour').hidden = true; jd = nowJD(); setRate(1); rig.drift = 0; card(true); }
const next = () => stop === STOPS.length - 1 ? endTour() : tour(stop + 1);
function setRate(r) { rate = r; $('time').value = String([...$('time').options].some(o => +o.value === r) ? r : 86400); if ($('time').value !== String(r)) $('time').selectedIndex = -1; }

// ---------- Infokarte ----------
const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
function card(show) {
  const o = sel; $('card').hidden = !show || !o; if (!show || !o) return;
  $('cKind').textContent = o.kind; $('cName').textContent = o.name; $('cText').textContent = o.text; facts();
}
function facts() {
  const o = sel, e = cat.by.earth, d = len(sub(o.pos, e.pos)), f = [], sand = 1e-3 / 12742e3, sized = !o.probe && !o.far || o.id === 'virgo';
  const shell = ['oort', 'radio', 'edge'].includes(o.id), D = shell ? o.r : d;
  if (sized) { const q = 2 * o.r / 12742e3; f.push(['Durchmesser', dist(2 * o.r) + (o.id === 'earth' ? '' : q >= 1 ? `, ${big(q)}-mal die Erde` : `, ${num(q * 100, 2)} % der Erde`)]); }
  if (o.id !== 'earth') {
    f.push([shell ? 'Radius von uns aus' : o.far ? 'Heutige Entfernung' : 'Entfernung zur Erde', dist(D)]);
    f.push([shell || D < 1e24 ? 'Licht braucht' : 'Sein Licht war unterwegs', dur(lookback(D))]);
    f.push(['Voyager 1 bräuchte (17 km/s)', dur(D / 16900)]);
    if (D < 1e13) f.push(['Auto mit 130 km/h', dur(D / (130 / 3.6))]);
    f.push(['Wäre die Erde ein Sandkorn (1 mm)', `${o.r * 2 * sand > 1e-5 && sized && !shell ? dist(2 * o.r * sand) + ' groß, ' : ''}${sandDist(D * sand)} entfernt`]);
  } else f.push(['Umfang', '40.075 km'], ['Menschen', 'über 8 Milliarden'], ['Bahntempo um die Sonne', '107.000 km/h']);
  $('cFacts').innerHTML = f.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('');
}
const sandDist = m => m < 1 ? `${num(m * 100, 2)} cm` : m < 1000 ? `${num(m, 2)} m` : m < LY / 10 ? `${big(m / 1000, 2)} km` : dist(m);

// ---------- Anzeige ----------
const PAST = [[4.54e9, 'vor ihrer Entstehung'], [3.5e9, 'glutheiß oder ganz ohne Leben'], [5.4e8, 'nur mit Einzellern und einfachstem Leben'], [2.3e8, 'mit den ersten Fischen und Wäldern'], [6.6e7, 'zur Zeit der Dinosaurier'], [2.8e6, 'mit Säugetieren, noch ohne Menschen'], [3e5, 'zur Zeit der Urmenschen'], [1.2e4, 'mit eiszeitlichen Jägern und Sammlern'], [5e3, 'mit den ersten Bauern'], [2050, 'zur Zeit der frühen Hochkulturen'], [1500, 'zur Zeit des Römischen Reichs'], [530, 'im Mittelalter'], [240, 'zur Zeit der Entdecker'], [115, 'zur Zeit der Industrialisierung']];
function readout() {
  const e = cat.by.earth, d = len(sub(rig.pos, e.pos)), alt = d < 8e7 ? d - e.r : d, px = 2 * e.r / d * uni.ppr, t = lookback(d), y = t / YEAR;
  $('rDist').textContent = dist(alt); $('rPix').textContent = px >= 1 ? `${num(px, px < 10 ? 2 : 3)} Pixel breit` : `1/${big(1 / px, 2)} Pixel breit`;
  const out = d > EDGE; $('rBackT').textContent = d > 1e24 ? 'Licht, das jetzt hier ankäme, startete vor' : 'Licht von der Erde braucht';
  $('rBack').textContent = out ? 'noch nie angekommen' : dur(t);
  $('rSeenRow').hidden = t < 60; const p = PAST.find(a => y >= a[0]);
  $('rSeen').textContent = out ? 'gar nicht' : p ? p[1] : y >= 2 ? `im Jahr ${Math.round(2000 + (jd - 2451545) / 365.25 - y)}` : `wie sie vor ${dur(t).replace('Jahre', 'Jahren').replace('Tage', 'Tagen')} war`;
  if (!sliding) $('scale').value = Math.log10(Math.max(d, 1)); const lg = Math.log10(d); ticks.forEach(k => k.el.classList.toggle('past', k.l <= lg));
  if (rig.mode === 'fly') { const v = rig.speed; $('vel').textContent = v < .05 * C ? `${num(v / 1000)} km/s` : `${big(v / C)} c`; $('vel').title = 'c = Lichtgeschwindigkeit'; }
  $('date').textContent = new Date((jd - 2440587.5) * 86400000).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
const ticks = [['Mond', 'moon', 3.84e8], ['Sonne', 'sun', AU], ['Neptun', 'neptune', 30 * AU], ['Oortsche Wolke', 'oort', 2e4 * AU], ['Nächster Stern', 'sProximaCentauri', 4.25 * LY], ['Funkblase', 'radio', 90 * LY], ['Zentrum der Milchstraße', 'sgra', 26670 * LY], ['Andromeda', 'm31', 2.5e6 * LY], ['Virgo-Haufen', 'virgo', 5.4e7 * LY], ['Sloan-Mauer', 'sloan', 1e9 * LY], ['Rand des Sichtbaren', 'edge', EDGE]].map(([n, id, m]) => ({ n, id, l: Math.log10(m) }));

// ---------- Namen im Raum ----------
const els = new Map();
function rank(o, cd, dS, dG) {        // 0 = nicht zeigen, sonst Vorrang
  if (o.id === 'earth') return 1000; if (o === sel && !o.noLabel) return 900; if (o.noLabel) return 0;
  const sep = o.solar && o.id !== 'sun' ? (o.probe && o.id !== 'jwst' ? len(o.pos) : o.el ? o.el.a : 1.5e9) / len(sub(rig.pos, o.parent === 'sun' ? [0, 0, 0] : cat.by[o.parent].pos)) * uni.ppr : 0;
  if (o.id === 'sun') return dS < 3e4 * LY ? 700 : 0;
  if (o.solar) { if (sep < 26 || (o.parent !== 'sun' && sep > 60000)) return 0; return o.kind === 'Planet' ? 600 : o.probe ? 330 : o.kind === 'Mond' ? 300 + o.r / 1e5 : 200; }
  if (o.star) return dS > 4000 * AU && dS < 4000 * LY ? 400 - o.pos.length - len(o.pos) / LY / 10 : 0;
  if (o.id === 'milkyway') return dG > 25 * KPC && dG < 40 * MPC ? 800 : 0;
  if (o.hole) return dG < 40 * KPC && dS > 300 * LY ? 500 : 0;
  if (o.galaxy) return dG > 30 * KPC && dG < 60 * MPC && len(o.pos) < dG * 40 ? 450 - Math.log10(cd / MPC + 1) * 20 + (o.id === 'm31' ? 40 : 0) : 0;
  if (o.far) return dS > 4 * MPC && len(o.pos) < dS * 25 && len(o.pos) > dS / 60 ? 350 : 0;
  return 0;
}
function labels() {
  uni.beginProject(); const cam = rig.pos, dS = len(cam), dG = len(sub(cam, GC)), want = [];
  let block = null; for (const { o } of uni.bodies) { const r = sub(o.pos, cam), d = len(r); if (o.r / d > .01 && (!block || o.r / d > block.a)) block = { o, a: o.r / d, dir: norm(r), d }; }
  for (const o of cat.list) {
    const cd = len(sub(o.pos, cam)), k = rank(o, cd, dS, dG); if (!k) continue;
    const p = uni.project(o.pos, cam); if (!p || p[0] < -60 || p[0] > uni.w + 20 || p[1] < 0 || p[1] > uni.h) continue;
    if (block && block.o !== o && cd > block.d) { const c = dot(norm(sub(o.pos, cam)), block.dir); if (c > Math.sqrt(1 - Math.min(block.a, .999) ** 2)) continue; }
    const px = o.body || o.star ? o.r / cd * uni.ppr : 0; if (px > uni.h * .8 && o.id !== 'earth') continue; if (px > uni.h * .45) continue;
    want.push({ o, k, x: p[0], y: p[1], px });
  }
  want.sort((a, b) => b.k - a.k); const taken = [...document.querySelectorAll('#ladder,#read,#card,#tour,#flight,header nav')].map(e => e.getBoundingClientRect()).filter(r => r.width).map(r => [r.left, r.top, r.width, r.height]), used = new Set();
  for (const w of want) {
    const o = w.o, us = o.id === 'earth', gx = o.galaxy || o.id === 'milkyway' ? Math.min(o.r / len(sub(o.pos, cam)) * uni.ppr * .62, uni.h * .3) : 0, off = w.px * .72 + (w.px > 6 ? 2 : 0); const x = w.x + (us && w.px < 9 ? 0 : off), y = w.y - 13 + gx - (w.px > 6 ? w.px * .72 : 0), W = o.name.length * 7.6 + 22 + (us ? 70 : 0);
    if (!us && taken.some(t => x < t[0] + t[2] && x + W > t[0] && y < t[1] + (t[3] || 21) && y + 21 > t[1])) continue; taken.push([x, y, W]); used.add(o.id);
    let el = els.get(o.id); if (!el) { el = document.createElement('b'); el.textContent = us ? 'Erde, hier sind wir' : o.name; el.dataset.id = o.id; el.className = us ? 'us' : o.kind === 'Mond' ? 'moon' : o.solar && o.kind !== 'Planet' && o.id !== 'sun' ? 'minor' : ''; $('labels').append(el); els.set(o.id, el); }
    if (us) el.classList.toggle('near', w.px > 9); el.classList.toggle('on', o === sel); el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; el.hidden = false;
  }
  for (const [id, el] of els) if (!used.has(id)) el.hidden = true;
}
function nearest() {
  let d = 3e26, o = null; for (const x of cat.list) { if (x.noLabel) continue; const solid = x.body || x.star || x.hole, q = Math.max(len(sub(x.pos, rig.pos)) - (solid ? x.r : 0), solid ? x.r * .01 : x.probe ? 50 : x.r * .02); if (q < d) { d = q; o = x; } }
  return { d, o };
}

// ---------- Schleife ----------
let last = 0, tick = 0, nearD = null;
let slow = 0, fast = 0;
function loop(ts) {
  requestAnimationFrame(loop); const raw = ts - last;
  if (raw < 250) { slow = raw > 34 ? slow + 1 : Math.max(0, slow - .5); fast = raw < 19 ? fast + 1 : 0; }     // Auflösung an die Grafikkarte anpassen
  if (slow > 20 && uni.q > .55) { uni.q *= .82; slow = 0; resize(); } else if (fast > 900 && uni.q < 1) { uni.q = Math.min(1, uni.q * 1.15); fast = 0; resize(); }
  const dt = Math.min((ts - last) / 1000 || 0, .1); last = ts; step(dt);
}
function step(dt) {
  clock += dt * Math.min(rate, 600); const old = rig.mode === 'fly' && nearD?.o?.solar ? [...nearD.o.pos] : null, ref = nearD?.o;
  jd = clamp(jd + dt * rate / 86400, 2433282.5, 2488069.5); updateSolar(cat, jd);
  if (old && nearD.d < ref.r * 200) rig.pos = add(rig.pos, sub(ref.pos, old));      // beim Fliegen mit dem nahen Himmelskörper mitziehen
  nearD = nearest(); rig.drift = !calm && (stop >= 0 || B.classList.contains('intro')) ? .012 : 0; rig.update(dt, nearD);
  // Im Startbild rückt die Erde nach rechts neben den Text
  const c = uni.cam, wide = innerWidth > 1000, sh = rig.shift && innerWidth > 800 ? .2 : stop >= 0 && wide ? -.07 : 0, ty = stop >= 0 && !wide ? .13 : rig.shift && innerWidth <= 800 ? .2 : 0; uni.sx = (uni.sx ?? sh) + (sh - (uni.sx ?? sh)) * Math.min(1, dt * 2); uni.sy = (uni.sy ?? ty) + (ty - (uni.sy ?? ty)) * Math.min(1, dt * 2);
  c.setViewOffset(uni.w, uni.h, -uni.sx * uni.w, uni.sy * uni.h, uni.w, uni.h);
  if (B.classList.contains('intro')) uni.showOrbits = false; else if (uni.showOrbits === false && !hideOrb) uni.showOrbits = true;
  uni.render(rig.pos, rig.q, jd, sel, clock);
  if (stop >= 0 && !rig.trip) { stopT += dt; if ($('tAuto').checked && stopT > 11 && stop < STOPS.length - 1) next(); }
  if (!B.classList.contains('intro')) { labels(); if (tick++ % 6 === 0) readout(); if (tick % 60 === 0 && stop < 0 && !$('card').hidden) facts(); }
}

// ---------- Bedienung ----------
function mode() { const f = rig.mode === 'fly'; B.classList.toggle('flying', f); $('mFly').setAttribute('aria-pressed', f); $('mOrbit').setAttribute('aria-pressed', !f); }
let hintT; function hint(t) { $('hint').textContent = t; $('hint').hidden = false; clearTimeout(hintT); hintT = setTimeout(() => { $('hint').hidden = true; }, 9000); }
function startFly() { if (stop >= 0) endTour(); B.classList.remove('intro'); rig.shift = 0; rig.fly(); mode(); }
function uiSetup() {
  const v = $('view'), P = new Map(); let pinch = 0, moved = 0;
  $('start').onclick = () => tour(0); $('free').onclick = () => { go('earth'); hint(matchMedia('(pointer:coarse)').matches ? 'Ziehen dreht, zwei Finger ändern den Abstand. Mit „Fliegen“ steuerst du selbst.' : 'Ziehen dreht, das Mausrad ändert den Abstand. Mit W A S D fliegst du frei.'); }; $('tourBtn').onclick = () => tour(0); $('home').onclick = () => go('earth');
  $('tNext').onclick = next; $('tPrev').onclick = () => tour(stop - 1); $('tEnd').onclick = endTour;
  $('cardX').onclick = () => card(false); $('mFly').onclick = startFly; $('mOrbit').onclick = () => { if (rig.mode === 'fly') { const n = nearD.o || cat.by.earth; sel = n; const s = n.body || n.star ? n.r : 0; rig.travel(n, Math.max(len(sub(rig.pos, n.pos)), s * 1.2), norm(sub(rig.pos, n.pos)), calm); card(true); } mode(); };
  $('speed').onchange = e => { rig.preset = e.target.value; rig.mult = 1; v.focus(); }; $('time').onchange = e => { rate = +e.target.value; v.focus(); }; $('date').onclick = () => { jd = nowJD(); };
  for (const [id, s] of [['fwd', 1], ['rev', -1]]) { const b = $(id); b.onpointerdown = e => { b.setPointerCapture(e.pointerId); rig.thrust = s; }; b.onpointerup = b.onpointercancel = () => { rig.thrust = 0; }; b.oncontextmenu = e => e.preventDefault(); b.onkeydown = e => { if (e.code === 'Space' || e.code === 'Enter') rig.thrust = s; }; b.onkeyup = b.onblur = () => { rig.thrust = 0; }; }
  v.onpointerdown = e => { v.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; pinch = 0; v.focus({ preventScroll: true }); };
  v.onpointermove = e => {
    const a = P.get(e.pointerId); if (!a) return; const dx = e.clientX - a[0], dy = e.clientY - a[1]; P.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
    if (P.size === 1) { const k = rig.mode === 'fly' ? 1 / uni.ppr : 2.6 / uni.h; rig.rotate(dx * k, dy * k); }
    else { const [p, q] = [...P.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (pinch) rig.zoom((pinch / d) ** 1.8); pinch = d; }
  };
  v.onpointerup = v.onpointercancel = e => {
    P.delete(e.pointerId); pinch = 0; if (moved > 6 || e.type !== 'pointerup' || B.classList.contains('intro')) return;
    uni.beginProject(); let hit = null; for (const { o } of uni.bodies) { const p = uni.project(o.pos, rig.pos); if (!p) continue; const r = Math.max(o.r / p[2] * uni.ppr, 0); if (r > 3 && Math.hypot(p[0] - e.clientX, p[1] - e.clientY) < r && (!hit || p[2] < hit.d)) hit = { o, d: p[2] }; }
    if (hit && hit.o !== sel) go(hit.o.id); else if (hit) card(true);
  };
  v.onwheel = e => { e.preventDefault(); rig.zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * .0022)); };
  $('labels').onclick = e => { const id = e.target.dataset.id; if (id) go(id); }; $('labels').onwheel = v.onwheel; $('labels').addEventListener('wheel', e => e.preventDefault(), { passive: false });
  const MOVE = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'KeyF', 'KeyQ', 'KeyE'];
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT/.test(e.target.tagName) && e.target.type !== 'checkbox' || document.querySelector('dialog[open]')) return;
    if (MOVE.includes(e.code)) { if (!ready) return; if (rig.mode !== 'fly') startFly(); rig.keys.add(e.code); } else if (e.code.startsWith('Shift')) rig.keys.add(e.code);
    else if (e.code === 'KeyH') B.classList.toggle('bare'); else if (e.code === 'KeyO') { hideOrb = !hideOrb; uni.showOrbits = !hideOrb; }
    else if (stop >= 0 && e.code === 'ArrowRight') next(); else if (stop > 0 && e.code === 'ArrowLeft') tour(stop - 1); else if (e.code === 'Escape' && B.classList.contains('bare')) B.classList.remove('bare');
  });
  addEventListener('keyup', e => rig.keys.delete(e.code)); addEventListener('blur', () => { rig.keys.clear(); rig.thrust = 0; });
  // Größenleiter
  const S = $('scale'), lo = +S.min, hi = +S.max;
  for (const t of ticks) { const b = t.el = document.createElement('button'); b.textContent = t.n; b.style.bottom = `calc(11px + (100% - 22px)*${(t.l - lo) / (hi - lo)})`; b.onclick = () => go(t.id); $('ticks').append(b); }
  S.oninput = () => {
    sliding = true; const d = 10 ** S.value, e = cat.by.earth; if (stop >= 0) endTour();
    if (rig.focus !== e || rig.mode === 'fly' || rig.trip) { const r = sub(rig.pos, e.pos); sel = e; rig.set(e, Math.max(len(r), e.r * 1.05), norm(r)); mode(); card(!$('card').hidden); } rig.dGoal = Math.max(d, e.r * 1.05);
  };
  S.onchange = () => { sliding = false; v.focus(); };
  // Dialoge
  const L = $('list'); const fill = () => {
    const q = $('search').value.trim().toLowerCase(), e = cat.by.earth.pos; let h = '';
    for (const g of [...new Set(cat.list.map(o => o.group))]) {
      let m = cat.list.filter(o => o.group === g && (!q || (o.name + ' ' + o.kind).toLowerCase().includes(q)));
      if (g !== 'Sonnensystem') m.sort((a, b) => len(a.pos) - len(b.pos)); else if (!q) { const top = m.filter(o => !o.parent || o.parent === 'sun'); m = top.flatMap(o => [o, ...m.filter(c => c.parent === o.id && o.id !== 'sun')]); }
      if (m.length) h += `<h3>${g}</h3>` + m.map(o => `<button data-id="${o.id}" class="${!q && o.parent && o.parent !== 'sun' ? 'child' : ''}"><span>${esc(o.name)}</span><em>${o.id === 'earth' ? 'hier sind wir' : dist(['oort', 'radio', 'edge'].includes(o.id) ? o.r : len(sub(o.pos, e)))}</em></button>`).join('');
    }
    L.innerHTML = h || '<p>Kein Ziel mit diesem Namen gefunden.</p>';
  };
  $('search').oninput = fill; $('search').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); L.querySelector('button')?.click(); } };
  $('goalsBtn').onclick = () => { $('search').value = ''; fill(); $('goals').showModal(); }; $('helpBtn').onclick = () => $('help').showModal();
  L.onclick = e => { const b = e.target.closest('button'); if (b) { $('goals').close(); go(b.dataset.id); } };
  for (const d of document.querySelectorAll('dialog')) d.onclick = e => { if (e.target === d) d.close(); };
  $('src').innerHTML = [['https://ssd.jpl.nasa.gov/horizons/', 'NASA/JPL Horizons', 'Bahnen von Planeten, Monden und Raumsonden'], ['https://ssd-api.jpl.nasa.gov/doc/sbdb_query.html', 'JPL Small-Body Database', 'Asteroiden und Kuipergürtel'], ['https://github.com/astronexus/HYG-Database', 'HYG-Datenbank v4.1, David Nash', 'Sterne, CC BY-SA 4.0'], ['https://doi.org/10.1088/0004-6256/145/4/101', 'Karachentsev u. a. 2013', 'nahe Galaxien (UNGC)'], ['https://doi.org/10.1088/0067-0049/199/2/26', 'Huchra u. a. 2012', '2MASS Redshift Survey, über VizieR'], ['https://www.sdss.org/dr18/', 'Sloan Digital Sky Survey DR18', 'ferne Galaxien und Quasare'], ['https://www.solarsystemscope.com/textures/', 'Solar System Scope', 'Planetenkarten, CC BY 4.0'], ['https://svs.gsfc.nasa.gov/4851/', 'NASA/GSFC Scientific Visualization Studio', 'Milchstraßenpanorama aus Gaia-Daten'], ['https://commons.wikimedia.org/wiki/File:Artist%E2%80%99s_impression_of_the_Milky_Way.jpg', 'NASA/JPL-Caltech/ESO/R. Hurt', 'Karte der Milchstraße'], ['https://commons.wikimedia.org/wiki/File:WMAP_2012.png', 'NASA/WMAP Science Team', 'kosmische Hintergrundstrahlung, neu eingefärbt'], ['https://science.nasa.gov/mission/voyager/voyager-1/voyager-1-what-is-a-light-day/', 'NASA Voyager', 'ein Lichttag Abstand'], ['https://science.nasa.gov/solar-system/oort-cloud/facts', 'NASA Science', 'Oortsche Wolke']].map(([u, n, t]) => `<li><a href="${u}" target="_blank" rel="noopener">${n}</a>: ${t}</li>`).join('');
  window.__app = { go, tour, rig, cat, uni, step, get jd() { return jd; }, get stop() { return stop; } };
}
boot().catch(e => { console.error(e); say(location.protocol === 'file:' ? 'Bitte über den kleinen Server starten: npm start' : `Start fehlgeschlagen: ${e.message}`); });
