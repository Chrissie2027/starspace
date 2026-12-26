// Konstanten (SI), Vektoren mit doppelter Genauigkeit, Koordinatensysteme, Kosmologie.
// Welt: Sonne im Ursprung, Meter, Ekliptik J2000, +Y = Nordpol der Ekliptik.
export const AU = 1.495978707e11, LY = 9.4607304725808e15, PC = 3.0856775814913673e16;
export const KPC = PC * 1e3, MPC = PC * 1e6, C = 299792458, D2R = Math.PI / 180, YEAR = 31557600;
export const EPOCH = 2461400.5;                 // JD der Horizons-Abfrage (26.12.2026)
const EPS = 23.4392911 * D2R, CE = Math.cos(EPS), SE = Math.sin(EPS);

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const mad = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const ecl = (x, y, z) => [x, z, -y];
export const eq = (x, y, z) => ecl(x, CE * y + SE * z, -SE * y + CE * z);
export function radec(ra, dec, r = 1) {
  const a = ra * D2R, d = dec * D2R;
  return eq(r * Math.cos(d) * Math.cos(a), r * Math.cos(d) * Math.sin(a), r * Math.sin(d));
}
// Galaktische Basis: GX zum Zentrum, GZ zum Nordpol, GY in Drehrichtung (l = 90°)
export const GZ = radec(192.85948, 27.12825);
export const GX = norm(mad(radec(266.40499, -28.93617), GZ, -dot(radec(266.40499, -28.93617), GZ)));
export const GY = cross(GZ, GX);
export const GC = mul(GX, 8178 * PC);

export function solveE(M, e) {
  M = ((M % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
  let E = e > .8 ? Math.PI * Math.sign(M || 1) : M + e * Math.sin(M);
  for (let i = 0; i < 30; i++) {
    const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= d; if (Math.abs(d) < 1e-13) break;
  }
  return E;
}
// Ellipse als zwei Halbachsenvektoren P, Q in Weltkoordinaten
export function orbitBasis(a, e, i, om, w) {
  const ci = Math.cos(i), si = Math.sin(i), co = Math.cos(om), so = Math.sin(om), cw = Math.cos(w), sw = Math.sin(w), b = a * Math.sqrt(1 - e * e);
  return {
    e, a,
    P: mul(ecl(co * cw - so * sw * ci, so * cw + co * sw * ci, sw * si), a),
    Q: mul(ecl(-co * sw - so * cw * ci, -so * sw + co * cw * ci, cw * si), b),
  };
}
export const onOrbit = (o, E) => { const c = Math.cos(E) - o.e, s = Math.sin(E); return [o.P[0] * c + o.Q[0] * s, o.P[1] * c + o.Q[1] * s, o.P[2] * c + o.Q[2] * s]; };

// Flaches ΛCDM, Planck 2018. Tabelle: Rotverschiebung, mitbewegte Entfernung (m), Rückblickzeit (s)
const H0 = 67.66e3 / MPC, Om = .3111, Or = 9.1e-5, tz = [], td = [], tt = [];
{
  const f = z => Math.sqrt(Or * (1 + z) ** 4 + Om * (1 + z) ** 3 + 1 - Om - Or);
  let d = 0, t = 0, zp = 0;
  for (let i = 0; i <= 4000; i++) {
    const z = Math.exp(i / 4000 * Math.log(1101)) - 1, m = (z + zp) / 2;
    d += C / H0 * (z - zp) / f(m); t += (z - zp) / f(m) / (1 + m) / H0;
    tz.push(z); td.push(d); tt.push(t); zp = z;
  }
}
const lerpTab = (xs, ys, x) => {
  if (x <= 0) return 0; if (x >= xs[xs.length - 1]) return ys[ys.length - 1];
  let a = 0, b = xs.length - 1; while (b - a > 1) { const m = a + b >> 1; xs[m] > x ? b = m : a = m; }
  return ys[a] + (ys[b] - ys[a]) * (x - xs[a]) / (xs[b] - xs[a]);
};
export const comoving = z => lerpTab(tz, td, z);
export const lookback = d => d < 1e23 ? d / C : lerpTab(td, tt, d);   // Sekunden
export const EDGE = 14260 * MPC;                                       // Teilchenhorizont, 46,5 Mrd. Lj

// --- Zahlen auf Deutsch ---
const nf = {};
export function num(x, p = 3) {
  if (!isFinite(x)) return '–';
  const d = x === 0 ? 0 : clamp(p - 1 - Math.floor(Math.log10(Math.abs(x)) + 1e-9), 0, 6);
  const r = d === 0 && p > 0 ? Number(x.toPrecision(Math.max(p, 1))) : x;
  return (nf[d] ??= new Intl.NumberFormat('de-DE', { maximumFractionDigits: d })).format(r);
}
const W = [[1e24, 'Quadrillionen'], [1e21, 'Trilliarden'], [1e18, 'Trillionen'], [1e15, 'Billiarden'], [1e12, 'Billionen'], [1e9, 'Mrd.'], [1e6, 'Mio.']];
export function big(x, p = 3) { for (const [v, n] of W) if (x >= v * .9995) return `${num(x / v, p)} ${n}`; return num(x, x >= 1000 ? Math.max(p, 3) : p); }
export function dist(m) {
  if (m < 1) return `${num(m * 1000, 2)} mm`;
  if (m < 1000) return `${num(m)} m`;
  if (m < .1 * AU) return `${big(m / 1000)} km`;
  if (m < .1 * LY) return `${num(m / AU)} AE`;
  return `${big(m / LY)} Lichtjahre`;
}
const pl = (v, one, many) => { const s = num(v, v >= 100 ? 3 : 2); return `${s} ${s === '1' ? one : many}`; };
export function dur(s) {
  if (s < 1) return `${num(s, 2)} Sekunden`;
  if (s < 100) return pl(s, 'Sekunde', 'Sekunden');
  if (s < 6000) return pl(s / 60, 'Minute', 'Minuten');
  if (s < 172800) return pl(s / 3600, 'Stunde', 'Stunden');
  if (s < YEAR) return pl(s / 86400, 'Tag', 'Tage');
  const y = s / YEAR; return y < 1e6 ? pl(y, 'Jahr', 'Jahre') : `${big(y)} Jahre`;
}
