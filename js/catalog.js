// Alle benannten Ziele. Zahlen: NASA Planetary Fact Sheet, IAU-Rotationsmodelle, NED/UNGC, JPL Horizons.
import { AU, LY, PC, KPC, MPC, C, EDGE, GC, GX, GY, GZ, EPOCH, D2R, ecl, radec, mul, add, sub, mad, norm, cross, comoving, orbitBasis, solveE, onOrbit } from './math.js';

const km = 1e3;
// pole: [RA, Dek, W0, Grad pro Tag]
const S = {
  sun: { name: 'Sonne', kind: 'Stern', r: 695700, tex: 'sun', pole: [286.13, 63.87, 84.176, 14.1844], text: 'Unser Stern. In der Sonne stecken 99,86 Prozent der Masse des ganzen Sonnensystems. Eineinhalb Millionen Kilometer Gas, und doch nur einer von über hundert Milliarden Sternen der Milchstraße.' },
  mercury: { name: 'Merkur', r: 2439.7, tex: 'mercury', pole: [281.01, 61.41, 329.5988, 6.1385108], text: 'Der sonnennächste und kleinste Planet. Tags über 400 °C, nachts minus 180 °C.' },
  venus: { name: 'Venus', r: 6051.8, tex: 'venus', atm: [1, .8, .5], pole: [272.76, 67.16, 160.2, -1.4813688], text: 'Fast so groß wie die Erde, aber unter dichten Wolken rund 460 °C heiß. Kein Planet kommt der Erde näher.' },
  earth: { name: 'Erde', r: 6371, tex: 'earth_day', atm: [.35, .6, 1], pole: [0, 90, 190.147, 360.9856235], text: 'Hier leben alle acht Milliarden Menschen. Jeder Mensch, von dem du je gehört hast, hat sein Leben auf dieser Kugel verbracht.' },
  moon: { name: 'Mond', kind: 'Mond', parent: 'earth', r: 1737.4, tex: 'moon', pole: [269.9949, 66.5392, 38.3213, 13.17635815], text: 'Der einzige andere Himmelskörper, den Menschen betreten haben. Zwischen Erde und Mond passen rund 30 Erdkugeln.' },
  mars: { name: 'Mars', r: 3389.5, tex: 'mars', atm: [.8, .5, .35], pole: [317.269, 54.433, 176.05, 350.891982], text: 'Halb so groß wie die Erde. Eine Reise dorthin dauert mit heutiger Technik etwa sieben Monate.' },
  jupiter: { name: 'Jupiter', r: 69911, flat: .935, tex: 'jupiter', pole: [268.057, 64.495, 284.95, 870.536], text: 'Der größte Planet. Mehr als 1.300 Erden hätten in ihm Platz.' },
  saturn: { name: 'Saturn', r: 58232, flat: .902, tex: 'saturn', ring: [74500, 140220], pole: [40.589, 83.537, 38.9, 810.7939], text: 'Seine Ringe sind rund 280.000 Kilometer breit, aber meist nur etwa zehn Meter dick.' },
  uranus: { name: 'Uranus', r: 25362, tex: 'uranus', atm: [.5, .8, .9], pole: [257.311, -15.175, 203.81, -501.16009], text: 'Der liegende Planet: Seine Drehachse ist um 98 Grad gekippt. Bisher war nur Voyager 2 dort, im Jahr 1986.' },
  neptune: { name: 'Neptun', r: 24622, tex: 'neptune', atm: [.3, .5, 1], pole: [299.36, 43.46, 249.978, 541.13978], text: 'Der äußerste Planet. Seit seiner Entdeckung im Jahr 1846 hat er die Sonne erst gut einmal umrundet.' },
  ceres: { name: 'Ceres', kind: 'Zwergplanet', r: 469.7, col: [.6, .58, .55], text: 'Der größte Körper im Asteroidengürtel.' },
  pluto: { name: 'Pluto', kind: 'Zwergplanet', r: 1188.3, col: [.95, .82, .68], pole: [132.993, -6.163, 302.695, 56.3625], text: 'Kleiner als unser Mond. New Horizons brauchte neuneinhalb Jahre bis dorthin.' },
  haumea: { name: 'Haumea', kind: 'Zwergplanet', r: 780, col: [.9, .9, .92], text: 'Ein eiförmiger Zwergplanet, der sich in vier Stunden einmal dreht.' },
  makemake: { name: 'Makemake', kind: 'Zwergplanet', r: 715, col: [.9, .7, .6], text: 'Ein Zwergplanet im Kuipergürtel, 2005 entdeckt.' },
  eris: { name: 'Eris', kind: 'Zwergplanet', r: 1163, col: [.92, .92, .95], text: 'Etwas schwerer als Pluto. Ihre Entdeckung kostete Pluto den Planetenstatus.' },
  sedna: { name: 'Sedna', kind: 'Zwergplanet-Kandidat', r: 498, col: [.85, .45, .35], text: 'Braucht mehr als zehntausend Jahre für eine Runde um die Sonne.' },
  halley: { name: 'Halleyscher Komet', kind: 'Komet', r: 5.5, col: [.5, .5, .5], text: 'Kehrt etwa alle 76 Jahre zurück, das nächste Mal 2061.' },
  phobos: { name: 'Phobos', kind: 'Mond', parent: 'mars', r: 11.3, col: [.6, .55, .5], text: 'Umrundet den Mars dreimal am Tag.' },
  deimos: { name: 'Deimos', kind: 'Mond', parent: 'mars', r: 6.2, col: [.65, .6, .5], text: 'Der kleinere der beiden Marsmonde.' },
  io: { name: 'Io', kind: 'Mond', parent: 'jupiter', r: 1821.6, col: [1, .9, .45], text: 'Der vulkanisch aktivste Körper im Sonnensystem.' },
  europa: { name: 'Europa', kind: 'Mond', parent: 'jupiter', r: 1560.8, col: [.95, .88, .78], text: 'Unter dem Eis liegt vermutlich ein Ozean mit mehr Wasser als in allen Meeren der Erde.' },
  ganymede: { name: 'Ganymed', kind: 'Mond', parent: 'jupiter', r: 2634.1, col: [.75, .7, .62], text: 'Der größte Mond im Sonnensystem, größer als der Merkur.' },
  callisto: { name: 'Kallisto', kind: 'Mond', parent: 'jupiter', r: 2410.3, col: [.55, .5, .45], text: 'Eine uralte, dicht mit Kratern bedeckte Welt.' },
  mimas: { name: 'Mimas', kind: 'Mond', parent: 'saturn', r: 198.2, col: [.8, .8, .8], text: 'Bekannt für seinen riesigen Krater Herschel.' },
  enceladus: { name: 'Enceladus', kind: 'Mond', parent: 'saturn', r: 252.1, col: [1, 1, 1], text: 'Schleudert Wasserfontänen aus einem Ozean unter dem Eis ins All.' },
  tethys: { name: 'Tethys', kind: 'Mond', parent: 'saturn', r: 531.1, col: [.9, .9, .88], text: 'Besteht fast ganz aus Wassereis.' },
  dione: { name: 'Dione', kind: 'Mond', parent: 'saturn', r: 561.4, col: [.85, .85, .83], text: 'Ein Eismond mit hellen Klippen.' },
  rhea: { name: 'Rhea', kind: 'Mond', parent: 'saturn', r: 763.8, col: [.8, .79, .77], text: 'Der zweitgrößte Saturnmond.' },
  titan: { name: 'Titan', kind: 'Mond', parent: 'saturn', r: 2574.7, col: [.95, .7, .3], atm: [1, .65, .3], text: 'Der einzige Mond mit dichter Atmosphäre. Es regnet dort flüssiges Methan.' },
  iapetus: { name: 'Iapetus', kind: 'Mond', parent: 'saturn', r: 734.5, col: [.6, .55, .48], text: 'Eine Seite hell wie Schnee, die andere dunkel wie Kohle.' },
  miranda: { name: 'Miranda', kind: 'Mond', parent: 'uranus', r: 235.8, col: [.75, .75, .75], text: 'Besitzt eine Klippe von rund 20 Kilometern Höhe.' },
  ariel: { name: 'Ariel', kind: 'Mond', parent: 'uranus', r: 578.9, col: [.8, .78, .75], text: 'Der hellste Uranusmond.' },
  umbriel: { name: 'Umbriel', kind: 'Mond', parent: 'uranus', r: 584.7, col: [.45, .45, .45], text: 'Der dunkelste der großen Uranusmonde.' },
  titania: { name: 'Titania', kind: 'Mond', parent: 'uranus', r: 788.4, col: [.7, .66, .62], text: 'Der größte Uranusmond.' },
  oberon: { name: 'Oberon', kind: 'Mond', parent: 'uranus', r: 761.4, col: [.65, .6, .57], text: 'Der äußerste große Uranusmond.' },
  triton: { name: 'Triton', kind: 'Mond', parent: 'neptune', r: 1353.4, col: [.95, .85, .82], text: 'Umkreist Neptun rückwärts. Vermutlich ein eingefangener Zwergplanet.' },
  charon: { name: 'Charon', kind: 'Mond', parent: 'pluto', r: 606, col: [.7, .67, .65], text: 'Halb so groß wie Pluto. Beide kreisen um einen Punkt zwischen ihnen.' },
  voyager1: { name: 'Voyager 1', kind: 'Raumsonde', r: .0061, text: 'Das fernste Objekt, das Menschen je gebaut haben. 1977 gestartet, seit dem 18. November 2026 mehr als einen Lichttag von der Erde entfernt.' },
  voyager2: { name: 'Voyager 2', kind: 'Raumsonde', r: .0061, text: 'Die einzige Sonde, die alle vier Riesenplaneten besucht hat.' },
  pioneer10: { name: 'Pioneer 10', kind: 'Raumsonde', r: .0041, text: 'Flog 1973 als erste Sonde am Jupiter vorbei. Kontakt zuletzt 2003.' },
  newhorizons: { name: 'New Horizons', kind: 'Raumsonde', r: .0016, text: 'Flog 2015 an Pluto vorbei und reist weiter durch den Kuipergürtel.' },
  jwst: { name: 'James-Webb-Teleskop', kind: 'Raumsonde', parent: 'earth', r: .0105, text: 'Blickt aus 1,5 Millionen Kilometern Abstand zur Erde fast bis zu den ersten Galaxien zurück.' },
};

const STAR = {
  'Proxima Centauri': ['Proxima Centauri', .154, 'Der nächste Stern nach der Sonne. Voyager 1 würde dorthin über 70.000 Jahre brauchen.'],
  'Rigil Kentaurus': ['Alpha Centauri A', 1.22, 'Der sonnenähnliche Hauptstern des nächsten Sternsystems.'],
  "Barnard's Star": ['Barnards Stern', .187, 'Ein Roter Zwerg, der schneller als jeder andere Stern über den Himmel wandert.'],
  Sirius: ['Sirius', 1.71, 'Der hellste Stern am Nachthimmel.'], Procyon: ['Prokyon', 2.05, 'Hauptstern im Kleinen Hund.'],
  Altair: ['Altair', 1.8, 'Dreht sich so schnell, dass er abgeplattet ist.'], Vega: ['Wega', 2.4, 'Hauptstern der Leier, Teil des Sommerdreiecks.'],
  Arcturus: ['Arktur', 25.4, 'Ein Roter Riese im Bärenhüter.'], Aldebaran: ['Aldebaran', 45, 'Das rote Auge des Stiers.'],
  Betelgeuse: ['Beteigeuze', 760, 'An der Stelle der Sonne würde dieser Überriese bis über die Marsbahn hinausreichen. Er wird als Supernova enden.'],
  Rigel: ['Rigel', 75, 'Ein Blauer Überriese im Orion, weit über 50.000-mal so leuchtstark wie die Sonne.'],
  Antares: ['Antares', 680, 'Der rote Überriese im Herzen des Skorpions.'], Polaris: ['Polarstern', 46, 'Steht fast genau über dem Nordpol der Erde.'],
  Deneb: ['Deneb', 203, 'Einer der fernsten Sterne, die man mit bloßem Auge leicht sieht.'], Canopus: ['Canopus', 73, 'Zweithellster Stern am Nachthimmel.'],
  Capella: ['Capella', 12, 'Eigentlich vier Sterne.'], Fomalhaut: ['Fomalhaut', 1.84, 'Von einem auffälligen Staubring umgeben.'],
  Spica: ['Spica', 7.5, 'Zwei heiße Sterne, die sich in vier Tagen umkreisen.'], Regulus: ['Regulus', 4.2, 'Das Herz des Löwen.'],
  Alcyone: ['Alkione (Plejaden)', 9.3, 'Hellster Stern der Plejaden, eines jungen Sternhaufens.'],
};
// RA, Dek, Mpc, Radius kpc, Typ, Neigung, Positionswinkel
const GAL = {
  lmc: ['Große Magellansche Wolke', 80.894, -69.756, .0499, 4.9, 'irr', 35, 120, 'Eine Begleitgalaxie der Milchstraße, am Südhimmel mit bloßem Auge sichtbar.'],
  smc: ['Kleine Magellansche Wolke', 13.187, -72.829, .0624, 2.9, 'irr', 60, 45, 'Die kleinere Nachbarin der Großen Magellanschen Wolke.'],
  m31: ['Andromedagalaxie', 10.685, 41.269, .77, 23.3, 'spiral', -77, 37, 'Die nächste große Galaxie. Ihr Licht, das wir heute sehen, startete vor 2,5 Millionen Jahren, als die ersten Menschen der Gattung Homo lebten.'],
  m33: ['Dreiecksgalaxie', 23.462, 30.66, .85, 9.2, 'spiral', 54, 23, 'Die drittgrößte Galaxie der Lokalen Gruppe.'],
  m81: ['Bodes Galaxie (M81)', 148.888, 69.065, 3.6, 14, 'spiral', 58, 157, 'Eine prächtige Spirale im Großen Bären.'],
  cena: ['Centaurus A', 201.365, -43.019, 3.8, 14, 'ell', 45, 35, 'Die nächste Radiogalaxie, mit einem aktiven Schwarzen Loch im Zentrum.'],
  m101: ['Feuerradgalaxie (M101)', 210.802, 54.349, 6.7, 26, 'spiral', 18, 39, 'Fast doppelt so breit wie die Milchstraße.'],
  m51: ['Whirlpool-Galaxie (M51)', 202.47, 47.195, 8.6, 11.6, 'spiral', 22, 172, 'An ihr wurde 1845 zum ersten Mal eine Spiralform erkannt.'],
  m104: ['Sombrerogalaxie (M104)', 189.998, -11.623, 9.55, 15, 'spiral', 84, 90, 'Wir sehen sie fast genau von der Kante.'],
  m87: ['M87', 187.706, 12.391, 16.6, 30, 'ell', 10, 0, 'Eine Riesengalaxie. Ihr Schwarzes Loch war 2019 das erste, von dem es ein Bild gab.'],
};
const mpcZ = z => comoving(z) / MPC;
const FAR = {
  virgo: ['Virgo-Haufen', 187.7, 12.4, 16.5, 2.2, 'Galaxienhaufen', 'Weit über tausend Galaxien, die einander durch ihre Schwerkraft festhalten.'],
  perseus: ['Perseus-Haufen', 49.95, 41.51, mpcZ(.0179), 2, 'Galaxienhaufen', 'Einer der massereichsten Haufen in unserer Nähe.'],
  norma: ['Großer Attraktor', 243.6, -60.9, 68, 5, 'Massenkonzentration', 'Zu dieser Region strömen hunderttausend Galaxien, auch unsere. Das ganze Einzugsgebiet heißt Laniakea.'],
  coma: ['Coma-Haufen', 194.95, 27.98, mpcZ(.0231), 3, 'Galaxienhaufen', 'Hier fand Fritz Zwicky 1933 den ersten Hinweis auf Dunkle Materie.'],
  bootes: ['Bootes-Leerraum', 222.5, 46, mpcZ(.05), 50, 'Kosmische Leere', 'Ein fast leerer Raum von rund 330 Millionen Lichtjahren Durchmesser.'],
  shapley: ['Shapley-Superhaufen', 201.98, -31.5, mpcZ(.048), 20, 'Superhaufen', 'Die größte Ansammlung von Galaxien in unserer Umgebung.'],
  sloan: ['Große Sloan-Mauer', 195, 3, mpcZ(.073), 60, 'Kosmisches Filament', 'Eine Kette von Galaxien, mehr als eine Milliarde Lichtjahre lang.'],
  q273: ['Quasar 3C 273', 187.278, 2.052, mpcZ(.158), .1, 'Quasar', 'Der erste erkannte Quasar: ein Schwarzes Loch, das heller strahlt als ganze Galaxien.'],
  ton618: ['Quasar TON 618', 187.104, 31.477, mpcZ(2.219), .1, 'Quasar', 'Enthält eines der massereichsten bekannten Schwarzen Löcher, viele Milliarden Sonnenmassen schwer.'],
  momz14: ['Galaxie MoM-z14', 150.093, 2.273, mpcZ(14.44), .1, 'Frühe Galaxie', 'Eine der fernsten bekannten Galaxien. Wir sehen sie, wie sie 280 Millionen Jahre nach dem Urknall aussah.'],
};

export function buildCatalog(hz, namedStars) {
  const list = [], by = {};
  const push = o => { list.push(o); by[o.id] = o; return o; };
  for (const [id, b] of Object.entries(S)) {
    const probe = b.kind === 'Raumsonde';
    const o = push({ ...b, id, kind: b.kind || 'Planet', r: b.r * km, view: probe ? b.r * km * 4.2 : null, solar: true, probe, body: !probe, group: 'Sonnensystem', pos: [0, 0, 0], parent: b.parent || (id === 'sun' ? null : 'sun') });
    if (b.flat) o.flat = b.flat;
    const e = hz.elements[id];
    if (e) { o.el = orbitBasis(e.A * km, e.EC, e.IN * D2R, e.OM * D2R, e.W * D2R); o.M0 = e.MA * D2R; o.n = e.N * D2R; }
    if (probe) { const v = hz.vectors[id]; o.p0 = mul(ecl(v.X, v.Y, v.Z), km); o.v0 = mul(ecl(v.VX, v.VY, v.VZ), km); }
  }
  push({ id: 'human', name: 'Ein Mensch', kind: 'Mensch', r: .85, view: 8, pos: [0, 0, 0], up: [0, 1, 0], group: 'Erde', text: 'Eine von über acht Milliarden. Dieser Mensch steht auf dem Tempelhofer Feld in Berlin.' });
  const m = hz.elements.emb;
  by.earth.el = orbitBasis(m.A * km, m.EC, m.IN * D2R, m.OM * D2R, m.W * D2R); by.earth.M0 = m.MA * D2R; by.earth.n = m.N * D2R;
  for (const s of namedStars) {
    const d = STAR[s.name]; if (!d) continue;
    push({ id: 's' + s.name.replace(/\W/g, ''), name: d[0], kind: 'Stern', star: true, r: d[1] * 6.957e8, text: d[2], M: s.M, ci: s.ci, pos: mul(s.p, PC), group: 'Sterne' });
  }
  push({ id: 'oort', name: 'Oortsche Wolke', kind: 'Rand des Sonnensystems', region: true, r: 1e5 * AU, view: 3e5 * AU, pos: [0, 0, 0], group: 'Sonnensystem', noLabel: true, text: 'Eine Hülle aus Eisbrocken, die niemand je direkt gesehen hat. Voyager 1 erreicht ihren Innenrand in etwa 300 Jahren und verlässt sie in rund 30.000.' });
  push({ id: 'radio', name: 'Unsere Funkblase', kind: 'Reichweite der Menschheit', region: true, r: 90 * LY, view: 420 * LY, pos: [0, 0, 0], group: 'Sterne', noLabel: true, text: 'So weit sind die ersten starken Fernsehsignale von 1936 gekommen. Außerhalb dieser Kugel kann niemand unsere Sendungen empfangen haben.' });
  push({ id: 'sgra', name: 'Sagittarius A*', kind: 'Schwarzes Loch', hole: true, r: 1.27e10, view: 3e11, pos: GC, group: 'Milchstraße', text: 'Das Schwarze Loch im Zentrum der Milchstraße, vier Millionen Sonnenmassen schwer. Es passt in die Merkurbahn.' });
  push({ id: 'milkyway', name: 'Milchstraße', kind: 'Spiralgalaxie', region: true, r: 50000 * LY, view: 150000 * LY, pos: GC, group: 'Milchstraße', text: 'Unsere Heimatgalaxie: 100 bis 400 Milliarden Sterne in einer Scheibe von rund 100.000 Lichtjahren Durchmesser. Die Sonne braucht über 200 Millionen Jahre für eine Runde.' });
  for (const [id, g] of Object.entries(GAL)) {
    const [name, ra, dec, d, r, type, inc, pa, text] = g, s = radec(ra, dec), n = norm(sub(radec(0, 90), mul(s, Math.sin(dec * D2R)))), e = cross(s, n).map(v => -v);
    const major = norm(add(mul(n, Math.cos(pa * D2R)), mul(e, Math.sin(pa * D2R)))), up = norm(add(mul(s, -Math.cos(inc * D2R)), mul(cross(s, major), Math.sin(inc * D2R))));
    push({ id, name, kind: type === 'spiral' ? 'Spiralgalaxie' : type === 'ell' ? 'Elliptische Galaxie' : 'Zwerggalaxie', galaxy: type, r: r * KPC, view: r * KPC * 3.2, basis: [major, cross(up, major), up], pos: mul(s, d * MPC), group: 'Nahe Galaxien', text });
  }
  for (const [id, [name, ra, dec, d, r, kind, text]] of Object.entries(FAR))
    push({ id, name, kind, region: true, far: true, r: r * MPC, view: Math.max(r * 5, 30) * MPC, pos: radec(ra, dec, d * MPC), group: 'Tiefes Universum', text });
  push({ id: 'edge', name: 'Rand des beobachtbaren Universums', kind: 'Kosmischer Horizont', region: true, r: EDGE, view: EDGE * 2.7, pos: [0, 0, 0], group: 'Tiefes Universum', noLabel: true, text: 'Von weiter her hat uns noch kein Licht erreicht. Die Kugel zeigt das älteste Licht überhaupt, 380.000 Jahre nach dem Urknall. Dahinter geht das Universum weiter, vielleicht unendlich.' });
  return { list, by };
}

const moonEl = jd => {           // mittlere Mondbahn mit Knoten- und Apsidendrehung
  const d = jd - 2451543.5, r = D2R;
  const o = orbitBasis(384400e3, .0549, 5.1454 * r, (125.1228 - .0529538083 * d) * r, (318.0634 + .1643573223 * d) * r);
  return [o, (115.3654 + 13.0649929509 * d) * r];
};
export const PLACE = { lat: 52.4738, lon: 13.4022 };      // Tempelhofer Feld, Berlin
export const TURN = 360.9856235 * D2R;                     // Erddrehung je Tag
export function updateSolar(cat, jd) {
  const dt = (jd - EPOCH) * 86400, { by, list } = cat;
  const [mo, mm] = moonEl(jd), mE = solveE(mm, mo.e), moon = onOrbit(mo, mE);
  for (const o of list) {
    if (!o.solar || o.id === 'sun') continue;
    if (o.id === 'moon') { o.el = mo; o.E = mE; o.pos = add(by.earth.pos, moon); continue; }
    let p; const base = o.parent === 'sun' ? [0, 0, 0] : by[o.parent].pos;
    if (o.p0) p = o.id === 'jwst' ? o.p0 : mad(o.p0, o.v0, dt);
    else { o.E = solveE(o.M0 + o.n * dt, o.el.e); p = onOrbit(o.el, o.E); }
    if (o.id === 'earth') p = mad(p, moon, -.0121505);
    o.pos = add(base, p);
  }
  by.earth.pole3 = bodyAxes(by.earth, jd)[1];
  const h = by.human, [x, n, z] = bodyAxes(by.earth, jd), a = PLACE.lat * D2R, l = PLACE.lon * D2R, o = add(mul(x, Math.cos(l)), mul(z, -Math.sin(l)));
  h.up = add(mul(o, Math.cos(a)), mul(n, Math.sin(a))); h.north = add(mul(o, -Math.sin(a)), mul(n, Math.cos(a))); h.east = cross(h.north, h.up); h.pos = mad(by.earth.pos, h.up, by.earth.r + h.r);
}
// Wolken drehen mit der Erde und ziehen im Westwind (rund 10 m/s) langsam nach Osten voraus. Anteil einer Umdrehung.
export const cloudDrift = jd => ((jd - EPOCH) * .0216 % 1 + 1) % 1;
// Achsen des Körpers in der Welt: [Nullmeridian, Pol, -90°O]
export function bodyAxes(o, jd) {
  const [ra, dec, w0, wd] = o.pole || [0, 90, 0, 20], W = ((w0 + wd * (jd - 2451545)) % 360) * D2R;
  const pole = radec(ra, dec), node = radec(ra + 90, 0), t = cross(pole, node);
  const x = add(mul(node, Math.cos(W)), mul(t, Math.sin(W)));
  return [x, pole, cross(x, pole)];
}
