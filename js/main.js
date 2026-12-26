import { AU, LY, PC, KPC, MPC, C, EDGE, GC, GZ, YEAR, add, sub, mul, mad, len, norm, dot, cross, clamp, smooth, big, num, dist, dur, lookback, radec } from './math.js';
import { buildCatalog, updateSolar } from './catalog.js';
import { Universe } from './render.js';
import { Rig } from './camera.js';
import { STOPS } from './tour.js';
import { LightRide, clock } from './light.js';
import { Player } from './music.js';
import { TURN, PLACE } from './catalog.js';
import { SOURCE, HISTORY, translate, mergeDays, parsePage, todayItems, ringColors, dayStart, radius, arrivals, when, msOf, ownItem, loadOwn, saveOwn } from './news.js';

const $ = id => document.getElementById(id), B = document.body, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const nowJD = () => Date.now() / 86400000 + 2440587.5;
let jd = nowJD(), rate = 1, cat, uni, rig, sel = null, ready = false, stop = -1, stopT = 0, sliding = false, bytes = 0, hideOrb = false;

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
  const fine = Math.max(screen.width, screen.height) > 1000;              // große Bildschirme bekommen die feinen Milchstraßenbilder, Handys die sparsamen
  const jobs = [Promise.all([text('data/news.json'), text('data/titel_de.json')]).then(([n, t]) => { news.de = JSON.parse(t); setDays(JSON.parse(n), false); }), text('data/models.json').then(t => uni.micro.addModels(JSON.parse(t))), uni.micro.loadGround(), uni.load('m31', 'andromeda.webp').then(t => uni.addAndromeda(t)), text('data/human.json').then(t => uni.micro.loadHuman(JSON.parse(t))), csv('data/stars.csv').then(r => uni.addStars(r)), T('sky', 'milkyway_sky.jpg'), T('mw', fine ? 'milkyway_top4k.webp' : 'milkyway_top.jpg').then(t => uni.addMilkyWay(t)),
    csv('data/galaxies.csv').then(r => uni.addGalaxies(r)), csv('data/sdss.csv').then(r => uni.addDeep(r)), csv('data/asteroids.csv').then(r => uni.addAsteroids(r)), T('cmb', 'cmb.jpg'), T('saturn_ring', 'saturn_ring.png'),
    ...'mercury venus mars jupiter saturn uranus neptune'.split(' ').map(n => T(n, n + '.jpg'))];
  const bad = (await Promise.allSettled(jobs)).filter(r => r.status === 'rejected'); ready = true; $('start').disabled = $('free').disabled = false;
  say(bad.length ? `${bad.length} Datei(en) fehlen, der Rest funktioniert.` : ''); bad.forEach(b => console.error(b.reason)); B.dataset.ready = 1;
  if (fine) uni.fineSky('milkyway_sky8k.webp').catch(e => console.warn('Feines Himmelsbild fehlt:', e.message));      // im Hintergrund, der Start wartet nicht darauf
}
function resize() { uni.resize(innerWidth, innerHeight); }

// ---------- Blickrichtungen ----------
const rotY = (v, a) => [v[0] * Math.cos(a) + v[2] * Math.sin(a), v[1], -v[0] * Math.sin(a) + v[2] * Math.cos(a)];
const sunny = (o, deg = 40, up = .22) => { const s = norm(mul(o.pos, -1)), r = rotY(s, deg * Math.PI / 180); return norm([r[0], r[1] + up, r[2]]); };
function introView() {
  const e = cat.by.earth, dir = sunny(e, 58), w = innerWidth > 800; rig.set(e, w ? 2.3e7 : 3.6e7, dir); rig.shift = 1;
}
function viewOf(o, s, d = 8) {
  if (s?.dir) return norm(s.dir);
  if (s?.toward) { const v = norm(sub(o.pos, cat.by[s.toward].pos)); return norm(add(rotY(v, .28), [0, .14, 0])); }
  if (s?.away) return norm(add(norm(mul(o.pos, -1)), mul(norm(cross(o.pos, [0, 1, 0])), s.away)));
  if (o.id === 'human') return norm(add(add(mul(o.up, d < 100 ? .42 : d < 1e5 ? 1.5 : 6), mul(o.north, -1)), mul(o.east, -.35)));
  if (o.probe) { const s = norm(mul(o.pos, -1)), r = rotY(s, o.id === 'jwst' ? 2.3 : 1.05); return norm([r[0], r[1] + .42, r[2]]); }
  if (o.id === 'm31') return norm(add(norm(mul(o.pos, -1)), mul(o.basis[2], .42)));
  if (o.id === 'milkyway') return STOPS.find(x => x.o === 'milkyway').dir;
  if (o.solar && o.id !== 'sun') return sunny(o, s?.sunny ?? 40, s?.lift);
  return null;
}
const viewDist = o => Math.max(1, .95 * innerHeight / innerWidth) * (o.view || (o.ring ? o.r * 6.5 : o.star || o.id === 'sun' ? o.r * 9 : o.r * 4.5));
function go(id, s) {
  const o = cat.by[id]; if (!o) return; sel = o; news.follow = false; news.pending = null; B.classList.remove('intro'); rig.shift = 0;
  endRide(); if (s && stop >= 0) news.show = s.news ? 'today' : null;
  if (light && !s?.keepLight) endLight(true);
  if (s?.noon) setJD(noonJD());
  const D = s?.news ? newsDist() : s?.d || viewDist(o); rig.travel(o, D, viewOf(o, s, D), calm); mode(); if (!s) { endTour(); card(true); } $('view').focus({ preventScroll: true });
}

const noonJD = () => Math.floor(nowJD() - .5) + 1 - PLACE.lon / 360;      // Sonnenhöchststand in Berlin am heutigen Tag

// ---------- Lichtflug ----------
let light = null, resume = -1;
function startLight() {
  resume = stop; if (news.open) openNews(null); if (stop >= 0) endTour(); B.classList.remove('intro'); rig.shift = 0; B.classList.add('lighting'); $('light').hidden = false; setJD(nowJD());
  light = new LightRide(cat); sel = null; rig.travel(light, 2.4e7, norm(add(mul(light.dir, -1), [0, .16, 0])), calm); light.wait = true; lightSpeed(1); $('lEnd').textContent = resume >= 0 ? 'Zurück zur Tour' : 'Lichtflug beenden'; mode(); lightPanel();
}
function lightSpeed(v) { light.speed = v; setRate(v); for (const b of $('light').querySelectorAll('[data-v]')) b.setAttribute('aria-pressed', +b.dataset.v === v); }
function endLight(silent) { light = null; B.classList.remove('lighting'); $('light').hidden = true; setRate(1); if (silent) return; if (resume >= 0) tour(resume + 1); else go('earth'); }
function lightPanel() {
  const l = light, left = (l.total - l.t) * C; $('lTime').textContent = clock(l.t); $('lBar').firstChild.style.width = `${l.t / l.total * 100}%`;
  $('lHead').textContent = l.done ? 'Angekommen' : 'Mit dem Licht zur Erde';
  $('lText').textContent = l.done ? `Das Licht der Sonne ist immer gut acht Minuten alt, wenn es uns erreicht. Ein Auto mit 130 km/h bräuchte ${dur(l.total * C / (130 / 3.6))}, Voyager 1 ${dur(l.total * C / 16900)}.` : `Schneller geht es nicht. Noch ${dist(left)} bis zur Erde. Der Weg ist fast völlig leer.`;
  $('lWay').innerHTML = l.marks().map(([n, t]) => `<li class="${l.t >= t ? 'in' : ''}"><span>${n}</span><span>${clock(t)}</span></li>`).join('');
}

// ---------- Tour ----------
function tour(i) {
  stop = clamp(i, 0, STOPS.length - 1); stopT = 0; $('hint').hidden = true; const s = STOPS[stop]; B.classList.add('touring'); $('tour').hidden = false;
  $('tHead').textContent = s.h; $('tText').textContent = s.t; $('tPrev').disabled = !stop; $('tLight').hidden = !s.light; $('tNext').textContent = stop === STOPS.length - 1 ? 'Selbst fliegen' : 'Weiter';
  $('tProg').innerHTML = STOPS.map((_, k) => `<i class="${k <= stop ? 'on' : ''}"></i>`).join('');
  if (light) endLight(true); if (s.rate === 1) setJD(nowJD()); go(s.o, s); setRate(s.rate);
}
function endTour() { if (stop < 0) return; news.show = news.open; stop = -1; B.classList.remove('touring'); $('tour').hidden = true; setJD(nowJD()); setRate(1); rig.drift = 0; card(true); }
const next = () => stop === STOPS.length - 1 ? endTour() : tour(stop + 1);
function setRate(r) { rate = r; $('time').value = String([...$('time').options].some(o => +o.value === r) ? r : 86400); if ($('time').value !== String(r)) $('time').selectedIndex = -1; }

// ---------- Infokarte ----------
const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
function card(show) {
  const o = sel; $('card').hidden = !show || !o; if (!show || !o) return;
  $('cKind').textContent = o.kind; $('cName').textContent = o.name; $('cText').textContent = o.text; facts();
}
function facts() {
  if (!sel) return;
  const o = sel, e = cat.by.earth, d = len(sub(o.pos, e.pos)), g = o.id === 'human', f = [], sand = 1e-3 / 12742e3, sized = !o.probe && !o.far || o.id === 'virgo';
  const shell = ['oort', 'radio', 'edge'].includes(o.id), D = shell ? o.r : d;
  if (g) { $('cFacts').innerHTML = [['Größe', '1,70 m'], ['Erdkugel im Vergleich', '7,5 Mio.-mal so breit'], ['Dieser Mensch dreht sich mit der Erde', `${num(TURN / 86400 * e.r * Math.cos(PLACE.lat * Math.PI / 180) * 3.6, 3)} km/h`], ['und fliegt mit ihr um die Sonne', '107.000 km/h']].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join(''); return; }
  if (o.probe) f.push(['Größte Ausdehnung', dist(2 * o.r)]);
  if (sized) { const q = 2 * o.r / 12742e3; f.push(['Durchmesser', dist(2 * o.r) + (o.id === 'earth' ? '' : q >= 1 ? `, ${big(q)}-mal die Erde` : `, ${num(q * 100, 2)} % der Erde`)]); }
  if (o.id !== 'earth') {
    f.push([shell ? 'Radius von uns aus' : o.far ? 'Heutige Entfernung' : 'Entfernung zur Erde', dist(D)]);
    f.push([shell || D < 1e24 ? 'Licht braucht' : 'Sein Licht war unterwegs', dur(lookback(D))]);
    if (o.id !== 'voyager1') f.push(['Voyager 1 bräuchte (17 km/s)', dur(D / 16900)]);
    if (D < 1e13) f.push(['Auto mit 130 km/h', dur(D / (130 / 3.6))]);
    f.push(['Wäre die Erde ein Sandkorn (1 mm)', `${o.r * 2 * sand > 1e-5 && sized && !shell ? dist(2 * o.r * sand) + ' groß, ' : ''}${sandDist(D * sand)} entfernt`]);
  } else f.push(['Umfang', '40.075 km'], ['Menschen', 'über 8 Milliarden'], ['Bahntempo um die Sonne', '107.000 km/h']);
  $('cFacts').innerHTML = f.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('');
}
const sandDist = m => m < 1 ? `${num(m * 100, 2)} cm` : m < 1000 ? `${num(m, 2)} m` : m < LY / 10 ? `${big(m / 1000, 2)} km` : dist(m);

// ---------- Anzeige ----------
const PAST = [[4.54e9, 'vor ihrer Entstehung'], [3.5e9, 'glutheiß oder ganz ohne Leben'], [5.4e8, 'nur mit Einzellern und einfachstem Leben'], [2.3e8, 'mit den ersten Fischen und Wäldern'], [6.6e7, 'zur Zeit der Dinosaurier'], [2.8e6, 'mit Säugetieren, noch ohne Menschen'], [3e5, 'zur Zeit der Urmenschen'], [1.2e4, 'mit eiszeitlichen Jägern und Sammlern'], [5e3, 'mit den ersten Bauern'], [2050, 'zur Zeit der frühen Hochkulturen'], [1500, 'zur Zeit des Römischen Reichs'], [530, 'im Mittelalter'], [240, 'zur Zeit der Entdecker'], [115, 'zur Zeit der Industrialisierung']];
function readout() {
  const e = cat.by.earth, d = len(sub(rig.pos, e.pos)), alt = d < 8e7 ? Math.max(d - e.r, 0) : d, px = 2 * e.r / d * uni.ppr, t = lookback(alt), y = t / YEAR;
  $('rDist').textContent = dist(alt); $('rPix').textContent = alt < 3e6 ? 'größer als das Bild' : px >= 1 ? `${num(px, px < 10 ? 2 : 3)} Pixel breit` : `1/${big(1 / px, 2)} Pixel breit`;
  const out = d > EDGE; $('rBackT').textContent = d > 1e24 ? 'Licht, das jetzt hier ankäme, startete vor' : 'Licht von der Erde braucht';
  $('rBack').textContent = out ? 'noch nie angekommen' : t < .001 ? 'weniger als 1 Millisekunde' : dur(t);
  $('rSeenRow').hidden = t < 60; const p = PAST.find(a => y >= a[0]);
  $('rSeen').textContent = out ? 'gar nicht' : p ? p[1] : y >= 2 ? `im Jahr ${Math.round(2000 + (jd - 2451545) / 365.25 - y)}` : `wie sie vor ${dur(t).replace('Jahre', 'Jahren').replace('Tage', 'Tagen')} war`;
  if (!sliding) $('scale').value = Math.log10(Math.max(alt, 2.5)); const lg = Math.log10(Math.max(alt, 1)); ticks.forEach(k => k.el.classList.toggle('past', k.l <= lg)); music.depth(lg);
  if (rig.mode === 'fly') { const v = rig.speed; $('vel').textContent = v < .05 * C ? `${num(v / 1000)} km/s` : `${big(v / C)} c`; $('vel').title = 'c = Lichtgeschwindigkeit'; }
  $('date').textContent = new Date((jd - 2440587.5) * 86400000).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
const ticks = [['Mensch', 'human', 3], ['Stadt', 'human', 3e4], ['Erde', 'earth', 1.2e7], ['Mond', 'moon', 3.84e8], ['Sonne', 'sun', AU], ['Neptun', 'neptune', 30 * AU], ['Oortsche Wolke', 'oort', 2e4 * AU], ['Nächster Stern', 'sProximaCentauri', 4.25 * LY], ['Funkblase', 'radio', 90 * LY], ['Zentrum der Milchstraße', 'sgra', 26670 * LY], ['Andromeda', 'm31', 2.5e6 * LY], ['Virgo-Haufen', 'virgo', 5.4e7 * LY], ['Sloan-Mauer', 'sloan', 1e9 * LY], ['Rand des Sichtbaren', 'edge', EDGE]].map(([n, id, m]) => ({ n, id, m, l: Math.log10(m) }));

// ---------- Namen im Raum ----------
const els = new Map();
function rank(o, cd, dS, dG) {        // 0 = nicht zeigen, sonst Vorrang
  if (uni.micro.sky > .3 && !['human', 'earth'].includes(o.id)) return 0; if (o.id === 'human') return cd < 6e5 || (o === sel && cd < 2e7) ? 940 : 0;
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
    const px = o.body || o.star || o.probe || o.id === 'human' ? o.r / cd * uni.ppr : 0; if (px > uni.h * .8 && o.id !== 'earth') continue; if (px > uni.h * .45 && !(o === sel && o.r < 50)) continue;
    want.push({ o, k, x: p[0], y: p[1], px });
  }
  if (light) { const p = uni.project(light.pos, cam); if (p) want.push({ o: { id: 'licht', wave: true, name: light.done ? 'Sonnenlicht, angekommen' : 'Licht' }, k: 960, x: p[0], y: p[1], px: 0 }); }
  for (const i of newsItems()) { const R = radius(i, jd), p = R && uni.project(mad(cat.by.earth.pos, waveDir(i), R), cam); if (!p || p[0] < 0 || p[0] > uni.w || p[1] < 0 || p[1] > uni.h || R / p[2] * uni.ppr < 30) continue; const y = new Date(msOf(i.jd)); want.push({ o: { id: i.id, wave: true, name: `${news.show !== 'history' ? clockT(i.jd) : y.getFullYear()} ${i.title}`.slice(0, 40) }, k: i.id === news.sel ? 950 : 380, x: p[0], y: p[1], px: 0 }); }
  want.sort((a, b) => b.k - a.k); const taken = [...document.querySelectorAll('#ladder,#read,#card,#news,#tour,#flight,header nav')].map(e => e.getBoundingClientRect()).filter(r => r.width).map(r => [r.left, r.top, r.width, r.height]), used = new Set();
  for (const w of want) {
    const o = w.o, us = o.id === 'earth', gx = o.galaxy || o.id === 'milkyway' ? Math.min(o.r / len(sub(o.pos, cam)) * uni.ppr * .62, uni.h * .3) : 0, W0 = o.wave ? 240 : 0, off = w.px * .72 + (w.px > 6 ? 2 : 0); const x = w.x + (us && w.px < 9 ? 0 : off), y = w.y - 13 + gx - (w.px > 6 ? w.px * .72 : 0), W = Math.min(W0 || 1e4, o.name.length * 7.6 + 22 + (us ? 70 : 0));
    if (!us && taken.some(t => x < t[0] + t[2] && x + W > t[0] && y < t[1] + (t[3] || 21) && y + 21 > t[1])) continue; taken.push([x, y, W]); used.add(o.id);
    let el = els.get(o.id); if (!el) { el = document.createElement('b'); el.textContent = us ? 'Erde, hier sind wir' : o.name; el.dataset.id = o.id; el.className = us ? 'us' : o.id === 'licht' ? 'ray' : o.wave ? 'wave' : o.kind === 'Mond' ? 'moon' : o.solar && o.kind !== 'Planet' && o.id !== 'sun' ? 'minor' : ''; $('labels').append(el); els.set(o.id, el); }
    if (us) el.classList.toggle('near', w.px > 9); el.classList.toggle('on', o === sel || o.id === news.sel); el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; el.hidden = false;
  }
  for (const [id, el] of els) if (!used.has(id)) el.hidden = true;
}
function nearest() {
  let d = 3e26, o = null; for (const x of cat.list) { if (x.noLabel) continue; const solid = x.body || x.star || x.hole || x.id === 'human', q = Math.max(len(sub(x.pos, rig.pos)) - (solid ? x.r : 0), solid ? x.r * (x.star || x.id === 'sun' ? .01 : 1e-5) : x.probe ? x.r : x.r * .02); if (q < d) { d = q; o = x; } }
  return { d, o };
}

// ---------- Nachrichten ----------
const news = { open: null, show: null, day: null, live: false, items: [], sel: null, asked: 0, days: [], today: [], de: {}, pickDay: null, own: [], follow: false };
const store = (() => { try { return localStorage; } catch { return { getItem: () => null, setItem() { throw 0; } }; } })();
const DAYS = 'starspace.tage', german = () => ({ ...cached('starspace.de'), ...news.de }), cached = k => { try { return JSON.parse(store.getItem(k)) || {}; } catch { return {}; } };
function setDays(list, live) {
  const kept = cached(DAYS); news.days = mergeDays(news.days, Array.isArray(kept) ? kept : [], list); if (live) { news.live = true; try { store.setItem(DAYS, JSON.stringify(news.days)); } catch {} }
  news.days.forEach((d, i) => uni.setDay(i, d.count, ringColors(d))); showDay(news.pickDay && news.days.some(d => d.date === news.pickDay) ? news.pickDay : null); translateAll();
}
let translating = false;
async function translateAll() {        // nur, was noch nicht übersetzt ist; bricht beim ersten Fehler still ab
  if (translating) return; translating = true; const have = german(), saved = cached('starspace.de'); let got = 0;
  try { if (news.live) for (const t of news.days.flatMap(d => d.topics)) if (!have[t.title]) { have[t.title] = saved[t.title] = await translate(t.title); got++; } } catch (e) { console.info(e.message); }
  translating = false; if (got) { try { store.setItem('starspace.de', JSON.stringify(Object.fromEntries(Object.entries(saved).slice(-150)))); } catch {} showDay(news.pickDay); }
}
function showDay(date) {
  const d = news.days.find(x => x.date === date) || news.days.at(-1); if (!d) return; news.pickDay = date; news.day = d; const old = news.today.find(i => i.id === news.sel)?.orig;
  $('nDays').innerHTML = news.days.map(x => `<button type="button" data-d="${esc(x.date)}" aria-pressed="${x === d}">${dayName(x.date)}</button>`).join(''); news.today = todayItems(d, german()); for (const [id, el] of els) if (id[0] === 'n' && /^n\d/.test(id)) { el.remove(); els.delete(id); }
  if (news.open === 'today') { const k = news.today.find(i => i.orig === old) || news.today[0]; news.sel = k?.id; newsList(); }
}
async function refreshNews() {
  if (Date.now() - news.asked < 6e5) return; news.asked = Date.now();
  try { const r = await fetch(SOURCE, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw Error(r.status); setDays([parsePage(await r.text())], true); } catch (e) { console.info('Weltstimmung nicht erreichbar, gespeicherter Stand bleibt:', e.message); }
}
const dayName = s => { const n = Math.round(Math.floor(nowJD() - .5) - (Date.parse(s) / 864e5 + 2440587)), [, m, d] = s.split('-'); return n === 0 ? 'Heute' : n === 1 ? 'Gestern' : `${+d}.${+m}.`; };
const newsItems = () => news.show === 'today' ? news.today || [] : news.show === 'history' ? HISTORY : news.show === 'own' ? news.own : [], picked = () => newsItems().find(i => i.id === news.sel);
const newsR = () => news.day ? Math.max((jd - dayStart(news.day)) * 86400 * C, 40 * AU) : 100 * AU, newsDist = () => newsR() * 1.9 * Math.max(1, innerHeight / innerWidth);
function openNews(m) {
  if (stop >= 0) endTour(); $('hint').hidden = true; news.open = news.show = m; B.classList.remove('intro'); rig.shift = 0; B.classList.toggle('newsing', !!m); $('news').hidden = !m; $('newsBtn').setAttribute('aria-pressed', !!m);
  endRide(); if (!m) return; setJD(nowJD()); setRate(1); $('nToday').setAttribute('aria-pressed', m === 'today'); $('nHist').setAttribute('aria-pressed', m === 'history'); $('nOwn').setAttribute('aria-pressed', m === 'own'); $('nForm').hidden = m !== 'own'; $('nDays').hidden = m !== 'today'; if (light) endLight(true); if (m === 'today') showDay(null); news.follow = false;
  if (m === 'today') refreshNews(); news.sel = m === 'today' ? news.today?.[0]?.id : HISTORY.find(h => h.title.includes('Mond')).id; newsList(); $('news').scrollTop = 0;
  if (m === 'own') { news.sel = news.own[0]?.id; newsList(); watchOwn(); return; }
  sel = cat.by.sun; rig.travel(sel, m === 'today' ? newsDist() : 260 * LY * Math.max(1, innerHeight / innerWidth), m === 'today' ? norm([.25, .78, .57]) : norm([.5, .35, .8]), calm); mode();
}
// Eigene Nachricht: Blick auf die Erde, der Ausschnitt wächst mit der Welle mit
const ownDist = () => { const i = picked(); return Math.max(1.5e9, i ? radius(i, jd) * 3.2 : 0) * Math.max(1, innerHeight / innerWidth); };
function watchOwn() { sel = cat.by.earth; rig.travel(sel, ownDist(), sunny(sel, 50, .7), calm); news.follow = true; mode(); }
function sendOwn() {
  const t = $('nText').value.trim().replace(/\s+/g, ' '); if (!t) return;
  const near = rig.focus === cat.by.earth && !rig.trip && rig.mode === 'orbit' && rig.d < 3e9, go = () => {
    setJD(nowJD()); setRate(1); const i = ownItem(t, $('nTo').value, Date.now()); news.own.unshift(i); news.sel = i.id; const kept = saveOwn(store, news.own); newsList(); if (!kept) $('nNote').textContent = 'Dieser Browser erlaubt kein Speichern. Die Nachricht verschwindet beim Schließen.'; toWay();
  };
  $('nText').value = ''; draft(); $('nText').blur(); if (near) { rig.dGoal = ownDist0(); news.follow = true; go(); } else { news.sel = null; setJD(nowJD()); setRate(1); watchOwn(); news.pending = go; }
}
const toWay = () => $('news').scrollTo({ top: $('nSel').offsetTop, behavior: calm ? 'auto' : 'smooth' });
const ownDist0 = () => 1.5e9 * Math.max(1, innerHeight / innerWidth), draft = () => { try { store.setItem('starspace.entwurf', $('nText').value); } catch {} };
const clockT = j => new Date(msOf(j)).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
function newsList() {
  const t = news.open === 'today', d = news.day; $('nList').innerHTML = newsItems().map(i => `<button data-id="${i.id}" aria-pressed="${i.id === news.sel}"><time>${t || news.open === 'own' ? clockT(i.jd) : new Date(msOf(i.jd)).getFullYear()}</time><span>${esc(i.title)}<i>${esc(news.open === 'own' ? `${new Date(msOf(i.jd)).toLocaleDateString('de-DE')}, an ${cat.by[i.to]?.name || 'alle'}` : i.sub)}</i></span></button>`).join('');
  $('nInfo').textContent = news.open === 'own' ? (news.own.length ? 'Deine Nachrichten:' : 'Dein Signal startet mit Lichtgeschwindigkeit in alle Richtungen. Zum Mond braucht es 1,3 Sekunden.') : !t ? 'Jede Kugel ist eine Sendung, die sich seit diesem Tag mit Lichtgeschwindigkeit ausbreitet.' : d ? `${big(d.n)} Meldungen vom ${d.date.split('-').reverse().join('.')}${d.end === 1 ? '' : `, bis ${clockT(dayStart(d) + d.end)} Uhr`}${news.live || d.end === 1 ? '' : ' (gespeicherter Stand)'}. Jeder Ring ist eine Viertelstunde, hell heißt viele Meldungen. Blau klingt negativer als der Tagesdurchschnitt, Gold durchschnittlich, Rosa positiver.` : 'Keine Tagesdaten vorhanden.';
  $('nNote').innerHTML = t ? `Aus <a href="${SOURCE}" target="_blank" rel="noopener">Weltstimmung</a>. Gezeigt ist, wie weit eine Sendung gekommen wäre, die im Moment der Meldung startet. Überschriften sind maschinell übersetzt.` : 'Gezeigt ist, wie weit das Signal gelaufen ist. Empfangen könnte man es mit unserer Technik schon nach wenigen Lichtjahren kaum noch, so schwach wird es.';
  if (news.open === 'own') $('nNote').textContent = 'Das ist eine Simulation, es wird nichts wirklich gefunkt. Deine Nachrichten bleiben in diesem Browser.';
  newsWay();
}
const WAY = ['moon', 'sun', 'mars', 'jupiter', 'saturn', 'neptune', 'voyager1', 'sProximaCentauri', 'sSirius', 'sVega', 'sArcturus', 'sAldebaran', 'sRegulus', 'sSpica', 'sAlcyone', 'sgra', 'm31'];
function newsWay() {
  const i = picked(); $('nSel').hidden = !i; $('nDel').hidden = news.open !== 'own'; if (!i) return; const R = radius(i, jd), e = cat.by.earth.pos, A = arrivals(i, WAY.map(id => ({ name: cat.by[id].name, d: len(sub(cat.by[id].pos, e)) })));
  $('nTitle').textContent = i.title; $('nNow').innerHTML = R ? `<strong>${dist(R)}</strong> weit gekommen, seit ${esc(dur(R / C).replace(/Tage$/, 'Tagen').replace(/Jahre$/, 'Jahren'))} unterwegs` : news.open === 'own' ? '<strong>gerade gesendet</strong>' : 'noch nicht gesendet';
  const to = news.open === 'own' && cat.by[i.to]; if (to) { const s = len(sub(to.pos, e)) / C / 86400; $('nNow').innerHTML += `<br>Ankunft bei ${esc(to.name)}: <b>${when(i.jd + s, jd)}</b><br>Früheste Antwort: <b>${when(i.jd + 2 * s, jd)}</b>`; }
  const k = A.findIndex(a => a.d > R), n = k < 0 ? A.length : k; $('nWay').innerHTML = A.slice(Math.max(0, n - 3), n + 4).map(a => `<li class="${a.d <= R ? 'in' : ''}"><span>${esc(a.name)}</span><span>${when(a.jd, jd)}</span></li>`).join('');
}
const golden = k => { const z = .75 - k * .17, a = k * 2.4; return [Math.sqrt(1 - z * z) * Math.cos(a), z, Math.sqrt(1 - z * z) * Math.sin(a)]; };
const waveDir = i => news.show === 'today' ? [Math.cos(i.lon * Math.PI / 180), 0, -Math.sin(i.lon * Math.PI / 180)] : i.dir ? radec(...i.dir) : golden(Math.max(0, newsItems().indexOf(i)) % 9);
function ride() {                          // Kamera reist kurz vor der Wellenfront mit
  const i = picked(); if (!i || !radius(i, jd)) return; const dir = news.show === 'today' ? norm(sub(cat.by.voyager1.pos, cat.by.earth.pos)) : waveDir(i), o = { r: 1, get pos() { return mad(cat.by.earth.pos, dir, radius(i, jd)); } };
  news.follow = false; sel = null; rig.travel(o, radius(i, jd) * .06, norm(add(dir, [0, .22, 0])), calm); mode(); if (news.show === 'today') { setRate(600); news.riding = true; } $('view').focus();
}
function endRide() { if (!news.riding) return; news.riding = false; if (rate === 600) { setJD(nowJD()); setRate(1); } }      // Zeitraffer der Wellenreise beenden
function newsFrame() {
  if (!rig.trip && news.pending) { const f = news.pending; news.pending = null; f(); }
  if (news.open === 'own' && news.follow && !rig.trip && rig.mode === 'orbit' && stop < 0) rig.dGoal = Math.max(rig.dGoal, ownDist());
  const I = news.show === 'today' ? newsItems() : newsItems().slice(0, 9); if (!news.show) { uni.news = null; return; }
  const t = news.show === 'today';
  uni.news = { days: t ? news.days.map(d => { const s = (jd - dayStart(d)) * 86400; return s > 0 ? { a0: s, a1: Math.max(0, s - d.end * 86400), on: d === news.day } : null; }) : null, waves: I.filter(i => !t || (i.id === news.sel && stop < 0)).map(i => ({ R: radius(i, jd), color: i.color, on: i.id === news.sel })) };
}

// ---------- Schleife ----------
let last = 0, tick = 0, nearD = null, music;
let slow = 0, fast = 0;
function loop(ts) {
  requestAnimationFrame(loop); const raw = ts - last;
  if (raw < 250) { slow = raw > 34 ? slow + 1 : Math.max(0, slow - .5); fast = raw < 19 ? fast + 1 : 0; }     // Auflösung an die Grafikkarte anpassen
  if (slow > 20 && uni.q > .55) { uni.q *= .82; slow = 0; resize(); } else if (fast > 900 && uni.q < 1) { uni.q = Math.min(1, uni.q * 1.15); fast = 0; resize(); }
  const dt = Math.min((ts - last) / 1000 || 0, .1); const lost = light || !last ? 0 : Math.max(0, raw / 1000 - dt); last = ts; step(dt, lost);
}
// Körper, der die fliegende Kamera mitnimmt: gemessen an seiner Größe der nächste, damit vorbeiziehende kleine Monde nicht stören
function holder() {
  let b = null, k = 1; for (const o of cat.list) if (o.solar && o.id !== 'sun') { const d = len(sub(rig.pos, o.pos)), q = d / Math.max(o.r * 200, 1e5); if (q < k) { k = q; b = { o, d }; } }
  return b;
}
// Einzige Stelle, die die Uhr stellt: Die Kamera bleibt dabei bei dem Körper, an dem sie gerade ist.
function setJD(v) {
  const j0 = jd, E = cat.by.earth, held = rig.mode === 'fly' ? holder() : null, base = held?.o, p0 = base?.pos, ground = base === E && held.d < E.r * 4;
  jd = clamp(v, 2433282.5, 2488069.5); updateSolar(cat, jd); const turn = (jd - j0) * TURN;
  if (p0) rig.pos = add(rig.pos, sub(base.pos, p0));
  if (ground) rig.carry(E.pole3, turn, E.pos, true); else if (rig.mode === 'orbit' && rig.focus?.id === 'human') rig.carry(E.pole3, turn, E.pos, false);
}
function step(dt, skip = 0) {          // skip: Sekunden, die im Hintergrund vergangen sind; nur die Uhr holt sie auf
  if (light && !rig.trip) { if (light.wait) { light.wait = false; light.t = .2; } if (light.step(dt)) { setRate(1); rig.dGoal = 2.4e7; } }
  setJD(jd + (dt + skip) * rate / 86400);
  nearD = nearest(); rig.drift = !calm && (stop >= 0 || B.classList.contains('intro')) ? -.012 : 0; rig.update(dt, nearD);
  // Im Startbild rückt die Erde nach rechts neben den Text
  const c = uni.cam, wide = innerWidth > 700, sh = rig.shift && innerWidth > 800 ? .2 : stop >= 0 && wide ? (innerHeight < 480 ? -.17 : -.07) : (news.open || light) && innerWidth > 800 ? -.1 : 0, ty = news.open && innerWidth <= 700 ? -.2 : stop >= 0 && !wide ? .13 : rig.shift && innerWidth <= 800 ? .2 : 0; uni.sx = (uni.sx ?? sh) + (sh - (uni.sx ?? sh)) * Math.min(1, dt * 2); uni.sy = (uni.sy ?? ty) + (ty - (uni.sy ?? ty)) * Math.min(1, dt * 2);
  c.setViewOffset(uni.w, uni.h, -uni.sx * uni.w, uni.sy * uni.h, uni.w, uni.h);
  if (B.classList.contains('intro')) uni.showOrbits = false; else if (uni.showOrbits === false && !hideOrb) uni.showOrbits = true;
  newsFrame(); uni.render(rig.pos, rig.q, jd, sel);
  if (stop >= 0 && !rig.trip) { stopT += dt; if ($('tAuto').checked && stopT > 11 && stop < STOPS.length - 1) next(); }
  if (!B.classList.contains('intro')) { labels(); if (tick++ % 6 === 0) { readout(); if (light) lightPanel(); B.classList.toggle('day', uni.micro.sky > .15); } if (tick % 30 === 0 && news.open && stop < 0) newsWay(); if (tick % 36000 === 0 && news.open === 'today') refreshNews(); if (tick % 60 === 0 && stop < 0 && !$('card').hidden) facts(); }
}

// ---------- Bedienung ----------
function mode() { const f = rig.mode === 'fly'; B.classList.toggle('flying', f); $('mFly').setAttribute('aria-pressed', f); $('mOrbit').setAttribute('aria-pressed', !f); }
let hintT; function hint(t) { $('hint').textContent = t; $('hint').hidden = false; clearTimeout(hintT); hintT = setTimeout(() => { $('hint').hidden = true; }, 9000); }
function startFly() { if (stop >= 0) endTour(); B.classList.remove('intro'); rig.shift = 0; rig.fly(); mode(); }
function uiSetup() {
  const v = $('view'), P = new Map(); let pinch = 0, moved = 0;
  const V = $('vol'), swap = () => music.set(!music.on);
  music = new Player(store, m => { for (const b of [$('musicBtn'), $('music0')]) b.setAttribute('aria-pressed', m.on); V.hidden = !m.on; V.value = m.vol; }); music.show(music);
  $('musicBtn').onclick = $('music0').onclick = swap; V.oninput = () => music.volume(+V.value); V.onchange = () => $('view').focus();
  for (const n of ['click', 'keydown']) addEventListener(n, () => { if (music.on && !music.m) music.play(); }, { once: true });      // gemerkte Musik beginnt mit der ersten Handlung
  $('start').onclick = () => tour(0); $('free').onclick = () => { go('earth'); hint(matchMedia('(pointer:coarse)').matches ? 'Ziehen dreht, zwei Finger ändern den Abstand. Mit „Fliegen“ steuerst du selbst.' : 'Ziehen dreht, das Mausrad ändert den Abstand. Mit W A S D fliegst du frei.'); }; $('tourBtn').onclick = () => tour(0); $('home').onclick = () => go('earth');
  $('tNext').onclick = next; $('tPrev').onclick = () => tour(stop - 1); $('tEnd').onclick = endTour;
  $('cardX').onclick = () => card(false); $('mFly').onclick = startFly; $('mOrbit').onclick = () => { if (rig.mode === 'fly') { const n = nearD.o || cat.by.earth; sel = n; const s = n.body || n.star ? n.r : 0; rig.travel(n, Math.max(len(sub(rig.pos, n.pos)), s * 1.2), norm(sub(rig.pos, n.pos)), calm); card(true); } mode(); };
  $('speed').onchange = e => { rig.preset = e.target.value; rig.mult = 1; v.focus(); }; $('time').onchange = e => { rate = +e.target.value; v.focus(); }; $('date').onclick = () => setJD(nowJD());
  for (const [id, s] of [['fwd', 1], ['rev', -1]]) { const b = $(id); b.onpointerdown = e => { b.setPointerCapture(e.pointerId); rig.thrust = s; }; b.onpointerup = b.onpointercancel = () => { rig.thrust = 0; }; b.oncontextmenu = e => e.preventDefault(); b.onkeydown = e => { if (e.code === 'Space' || e.code === 'Enter') rig.thrust = s; }; b.onkeyup = b.onblur = () => { rig.thrust = 0; }; }
  v.onpointerdown = e => { v.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; pinch = 0; news.follow = false; v.focus({ preventScroll: true }); };
  v.onpointermove = e => {
    const a = P.get(e.pointerId); if (!a) return; const dx = e.clientX - a[0], dy = e.clientY - a[1]; P.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
    if (P.size === 1) { const k = rig.mode === 'fly' ? 1 / uni.ppr : 2.6 / uni.h; rig.rotate(dx * k, dy * k); }
    else { const [p, q] = [...P.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (pinch) rig.zoom((pinch / d) ** 1.8); pinch = d; }
  };
  v.onpointerup = v.onpointercancel = e => {
    P.delete(e.pointerId); pinch = 0; if (moved > 6 || e.type !== 'pointerup' || B.classList.contains('intro')) return;
    uni.beginProject(); let hit = null; for (const { o } of uni.bodies) { const p = uni.project(o.pos, rig.pos); if (!p) continue; const r = Math.max(o.r / p[2] * uni.ppr, 0); if (r > 3 && len(sub(o.pos, rig.pos)) > o.r * 1.5 && Math.hypot(p[0] - e.clientX, p[1] - e.clientY) < r && (!hit || p[2] < hit.d)) hit = { o, d: p[2] }; }
    if (hit && hit.o !== sel) go(hit.o.id); else if (hit) card(true);
  };
  v.onwheel = e => { e.preventDefault(); news.follow = false; rig.zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * .0022)); };
  $('labels').onclick = e => { const id = e.target.dataset.id; if (!id) return; if (/^[nhm]\d/.test(id)) { news.sel = id; newsList(); } else go(id); };
  $('newsBtn').onclick = () => openNews(news.open ? null : 'today'); $('nX').onclick = () => openNews(null); $('nToday').onclick = () => openNews('today'); $('nHist').onclick = () => openNews('history'); $('nOwn').onclick = () => openNews('own');
  news.own = loadOwn(store); $('nTo').innerHTML = WAY.map(id => `<option value="${id}">${esc(cat.by[id].name)}</option>`).join(''); $('nTo').value = 'sProximaCentauri'; $('nText').value = store.getItem('starspace.entwurf') || ''; $('nText').oninput = draft;
  $('nDays').onclick = e => { const b = e.target.closest('button'); if (!b) return; showDay(b.dataset.d); news.sel = news.today[0]?.id; newsList(); sel = cat.by.sun; rig.travel(sel, newsDist(), norm([.25, .78, .57]), calm); };
  $('tLight').onclick = startLight; $('lEnd').onclick = $('lX').onclick = () => endLight(); $('light').addEventListener('click', e => { const v = +e.target.dataset?.v; if (v && !light.done) lightSpeed(v); });
  $('nForm').onsubmit = e => { e.preventDefault(); sendOwn(); }; $('nText').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendOwn(); } };
  $('nDel').onclick = () => { const id = news.sel; news.own = news.own.filter(i => i.id !== id); saveOwn(store, news.own); els.get(id)?.remove(); els.delete(id); news.sel = news.own[0]?.id; newsList(); }; $('nRide').onclick = ride;
  $('nList').onclick = e => { const b = e.target.closest('button'); if (b) { news.sel = b.dataset.id; newsList(); if (news.open === 'own') watchOwn(); toWay(); } }; $('labels').onwheel = v.onwheel; $('labels').addEventListener('wheel', e => e.preventDefault(), { passive: false });
  const MOVE = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'KeyF', 'KeyQ', 'KeyE'];
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'checkbox' || document.querySelector('dialog[open]')) return;
    if (MOVE.includes(e.code)) { if (!ready) return; if (rig.mode !== 'fly') startFly(); rig.keys.add(e.code); } else if (e.code.startsWith('Shift')) rig.keys.add(e.code);
    else if (e.code === 'KeyH') B.classList.toggle('bare'); else if (e.code === 'KeyM') { if (!e.repeat) music.set(!music.on); } else if (e.code === 'KeyO') { hideOrb = !hideOrb; uni.showOrbits = !hideOrb; }
    else if (stop >= 0 && e.code === 'ArrowRight') next(); else if (stop > 0 && e.code === 'ArrowLeft') tour(stop - 1); else if (e.code === 'Escape' && B.classList.contains('bare')) B.classList.remove('bare');
  });
  addEventListener('keyup', e => rig.keys.delete(e.code)); addEventListener('blur', () => { rig.keys.clear(); rig.thrust = 0; });
  // Größenleiter
  const S = $('scale'), lo = +S.min, hi = +S.max;
  for (const t of ticks) { const b = t.el = document.createElement('button'); b.textContent = t.n; b.style.bottom = `calc(11px + (100% - 22px)*${(t.l - lo) / (hi - lo)})`; b.onclick = () => { if (t.id === 'human') { endTour(); go('human', { d: t.m > 100 ? 4.2e4 : 8 }); card(!news.open); } else go(t.id); }; $('ticks').append(b); }
  S.oninput = () => {
    sliding = true; const d = 10 ** S.value, e = cat.by.earth; if (stop >= 0) endTour();
    const hu = cat.by.human; if (light) endLight(true);
    if (d < 1.2e7) { const fresh = rig.focus !== hu || rig.mode === 'fly', dir = fresh ? viewOf(hu, null, d) : rig.trip?.dir || rig.back(), b = e.r * dot(dir, hu.up), k = d * (2 * e.r + d), D = Math.max(k / (b + Math.sqrt(b * b + k)), 3);      // Höhe → Abstand entlang der Blickrichtung
      if (rig.focus !== hu || rig.mode === 'fly') { sel = hu; rig.travel(hu, D, dir, calm); rig.trip.dir = dir; mode(); card(!news.open); } else if (rig.trip) rig.trip.w1 = D; rig.dGoal = D; return; }
    if (rig.focus !== e || rig.mode === 'fly' || rig.trip) { const r = sub(rig.pos, e.pos); sel = e; rig.set(e, Math.max(len(r), e.r * 1.05), norm(r)); mode(); card(!$('card').hidden); } rig.dGoal = d < 8e7 ? d + e.r : d;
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
    if (!q || 'lichtflug von der sonne zur erde'.includes(q)) h = `<h3>Erlebnis</h3><button data-id="licht"><span>Lichtflug von der Sonne zur Erde</span><em>gut 8 Minuten</em></button>` + h;
    L.innerHTML = h || '<p>Kein Ziel mit diesem Namen gefunden.</p>';
  };
  $('search').oninput = fill; $('search').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); L.querySelector('button')?.click(); } };
  $('goalsBtn').onclick = () => { $('search').value = ''; fill(); $('goals').showModal(); }; $('helpBtn').onclick = () => $('help').showModal();
  L.onclick = e => { const b = e.target.closest('button'); if (b) { $('goals').close(); b.dataset.id === 'licht' ? startLight() : go(b.dataset.id); } };
  for (const d of document.querySelectorAll('dialog')) d.onclick = e => { if (e.target === d) d.close(); };
  $('src').innerHTML = [['https://ssd.jpl.nasa.gov/horizons/', 'NASA/JPL Horizons', 'Bahnen von Planeten, Monden und Raumsonden'], ['https://ssd-api.jpl.nasa.gov/doc/sbdb_query.html', 'JPL Small-Body Database', 'Asteroiden und Kuipergürtel'], ['https://github.com/astronexus/HYG-Database', 'HYG-Datenbank v4.1, David Nash', 'Sterne, CC BY-SA 4.0'], ['https://doi.org/10.1088/0004-6256/145/4/101', 'Karachentsev u. a. 2013', 'nahe Galaxien (UNGC)'], ['https://doi.org/10.1088/0067-0049/199/2/26', 'Huchra u. a. 2012', '2MASS Redshift Survey, über VizieR'], ['https://www.sdss.org/dr18/', 'Sloan Digital Sky Survey DR18', 'ferne Galaxien und Quasare'], [SOURCE, 'Weltstimmung', 'Nachrichten des Tages aus GDELT'], ['https://ui.adsabs.harvard.edu/abs/1978Sci...199..377S/abstract', 'Sullivan u. a. 1978', 'Reichweite unserer Fernsehsignale'], ['https://gdi.berlin.de/', 'Geoportal Berlin, TrueDOP 2024', 'Luftbilder, dl-de/zero-2-0'], ['https://s2maps.eu/', 'Sentinel-2 cloudless 2016 von EOX IT Services GmbH', 'Satellitenbilder, enthält veränderte Copernicus-Sentinel-Daten 2016, CC BY 4.0'], ['https://science.nasa.gov/3d-resources/', 'NASA 3D Resources', 'Modelle der Raumsonden'], ['https://github.com/microsoft/Microsoft-Rocketbox', 'Microsoft Rocketbox', 'Modell des Menschen, MIT-Lizenz'], ['https://galex.stsci.edu/', 'NASA GALEX', 'Andromeda im Ultraviolett, über CDS hips2fits'], ['https://irsa.ipac.caltech.edu/Missions/wise.html', 'NASA/JPL-Caltech WISE', 'Andromeda im Infrarot, über CDS hips2fits'], ['https://mymemory.translated.net/', 'MyMemory', 'Übersetzung der Überschriften'], ['https://www.solarsystemscope.com/textures/', 'Solar System Scope', 'Planetenkarten, CC BY 4.0'], ['https://svs.gsfc.nasa.gov/4851/', 'NASA/GSFC Scientific Visualization Studio', 'Milchstraßenpanorama aus Gaia-Daten'], ['https://commons.wikimedia.org/wiki/File:Artist%E2%80%99s_impression_of_the_Milky_Way.jpg', 'NASA/JPL-Caltech/ESO/R. Hurt', 'Karte der Milchstraße'], ['https://commons.wikimedia.org/wiki/File:WMAP_2012.png', 'NASA/WMAP Science Team', 'kosmische Hintergrundstrahlung, neu eingefärbt'], ['https://science.nasa.gov/mission/voyager/voyager-1/voyager-1-what-is-a-light-day/', 'NASA Voyager', 'ein Lichttag Abstand'], ['https://science.nasa.gov/solar-system/oort-cloud/facts', 'NASA Science', 'Oortsche Wolke']].map(([u, n, t]) => `<li><a href="${u}" target="_blank" rel="noopener">${n}</a>: ${t}</li>`).join('');
  window.__app = { music, setRate, STOPS, startLight, get light() { return light; }, news, openNews, go, tour, rig, cat, uni, step, get jd() { return jd; }, get stop() { return stop; } };
}
boot().catch(e => { console.error(e); say(location.protocol === 'file:' ? 'Bitte über den kleinen Server starten: npm start' : `Start fehlgeschlagen: ${e.message}`); });
