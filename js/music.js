// Ruhige Weltraummusik, live erzeugt (Web Audio): keine Aufnahmen, keine Lizenzen, keine Wiederholung vom Band.
// Je weiter weg von der Erde, desto offener, tiefer und leerer wird der Klang.
import { clamp } from './math.js';

// Akkorde (MIDI-Töne) je Raum, alle aus demselben Tonvorrat (D-Dur ohne Leitton), damit jeder Übergang passt
export const ROOMS = [
  { to: 8, name: 'Erde', chords: [[50, 57, 64, 66, 69], [43, 55, 59, 62, 67], [47, 54, 62, 66, 69], [52, 55, 59, 71], [45, 52, 57, 64, 67]] },
  { to: 14.5, name: 'Sonnensystem', chords: [[50, 57, 64, 66], [43, 55, 59, 62], [52, 59, 67, 69], [47, 57, 62, 64]] },
  { to: 19.5, name: 'Sterne', chords: [[47, 54, 62, 69], [45, 52, 59, 64], [43, 50, 59, 66], [52, 55, 57, 64]] },
  { to: 23.5, name: 'Galaxien', chords: [[45, 52, 59, 62], [43, 50, 57, 66], [40, 47, 55, 64]] },
  { to: Infinity, name: 'Rand', chords: [[45, 52, 57, 64], [43, 50, 59, 62], [47, 54, 57, 66]] }];
const SWELL = Array.from({ length: 65 }, (_, i) => Math.sin(i / 64 * Math.PI / 2) ** 2);      // weiches An- und Abschwellen
const BELLS = [74, 76, 78, 81, 83, 86, 88, 90];
export const LOUD = .68;                       // Regler ganz oben: laut, aber ohne Übersteuern
export const hz = m => 440 * 2 ** ((m - 69) / 12);
export const room = lg => ROOMS.find(r => lg < r.to) || ROOMS[ROOMS.length - 1];

export class Music {
  constructor(ctx, rnd = Math.random) {
    this.ctx = ctx; this.rnd = rnd; this.lg = 7; this.i = 0; this.padAt = this.bellAt = 0;
    const g = v => { const n = ctx.createGain(); n.gain.value = v; return n; };
    this.out = g(0); const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 6; lim.attack.value = .02; lim.release.value = .5;
    this.dry = g(.36); this.wet = g(.8); const hall = ctx.createConvolver(); hall.buffer = this.hall(6);
    this.bus = g(1); this.bus.connect(this.dry).connect(lim); this.bus.connect(hall).connect(this.wet).connect(lim); lim.connect(this.out).connect(ctx.destination);
    // Echo für die Glockentöne
    this.echo = ctx.createDelay(2); this.echo.delayTime.value = .73; const fb = g(.42); this.echo.connect(fb).connect(this.echo); this.echo.connect(this.bus);
    this.voices = new Map(); this.pads = this.strings();
    // Tiefer Grund, nur ein Hauch, der kommt und ganz verschwindet
    const low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 210; this.drone = g(.009); low.connect(this.drone).connect(this.bus);
    for (const [m, d, v] of [[38, -.8, .5], [38, .8, .5], [45, 2, .28], [26, 0, .5]]) this.osc('triangle', hz(m), d).connect(g(v)).connect(low);
    this.lfo(.013, .009, this.drone.gain);
    // Rauschen wie ferner Wind
    const b = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate), x = b.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = rnd() * 2 - 1;
    const n = ctx.createBufferSource(); n.buffer = b; n.loop = true; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = .9; try { bp.frequency.automationRate = 'k-rate'; } catch {} this.lfo(.017, 220, bp.frequency);
    this.wind = g(.012); n.connect(bp).connect(this.wind).connect(this.bus); n.start();
  }
  osc(type, f, cents = 0) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = cents; o.start(); return o; }
  lfo(f, depth, param) { const g = this.ctx.createGain(); g.gain.value = depth; this.osc('sine', f).connect(g).connect(param); }
  hall(sec) {                                 // Nachhall eines sehr großen Raums: abklingendes, immer dumpferes Rauschen
    const c = this.ctx, n = Math.round(sec * c.sampleRate), b = c.createBuffer(2, n, c.sampleRate);
    for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let y = 0; for (let i = 0; i < n; i++) { const t = i / n; y += (this.rnd() * 2 - 1 - y) * (.5 * (1 - t) ** 2 + .03); d[i] = y * (1 - t) ** 3 * Math.min(1, i / (c.sampleRate * .04)); } }
    return b;
  }
  // Streicherklang: Schleife aus vielen leicht gestreuten Teiltönen, links und rechts verschieden. Einmal gerechnet, kostet beim Abspielen fast nichts.
  choir(m) {
    const c = this.ctx, S = c.sampleRate, sec = 9, n = S * sec, b = c.createBuffer(2, n, S), f0 = hz(m);
    const d = b.getChannelData(0), r = b.getChannelData(1);
    for (let h = 1; h <= 9 && h * f0 < 2600; h++) for (let v = 0; v < 7; v++) {
      const cents = (v - 3) * 4 + (this.rnd() - .5) * 3, w = 2 * Math.PI * Math.round(h * f0 * 2 ** (cents / 1200) * sec) / n;          // ganze Schwingungen: Schleife ohne Naht
      const a = .3 / h ** 1.25 * Math.exp(-(((v - 3) / 2.4) ** 2)), q = 2 * Math.cos(w), ph = this.rnd() * 6.283; let y1 = a * Math.sin(ph - w), y2 = a * Math.sin(ph - 2 * w);
      for (let i = 0; i < n; i++) { const y = q * y1 - y2; d[i] += y; y2 = y1; y1 = y; }
    }
    const cut = Math.floor(n * .38); r.set(d.subarray(cut)); r.set(d.subarray(0, cut), n - cut);      // rechts dieselbe Schleife versetzt: klingt unabhängig, also breit
    return b;
  }
  strings() {
    const c = this.ctx, inp = c.createGain(), hp = c.createBiquadFilter(), lp = this.tone = c.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 130; hp.Q.value = .3; lp.type = 'lowpass'; lp.frequency.value = 850; lp.Q.value = .3; this.lfo(.019, 260, lp.frequency); inp.connect(hp).connect(lp).connect(this.bus);
    try { lp.frequency.automationRate = 'k-rate'; } catch {}                 // spart Rechenzeit, die Bewegung ist ohnehin langsam
    this.sets = [47, 62].map(m => [m, this.choir(m)]); return inp;
  }
  // Akkordwechsel: gemeinsame Töne bleiben liegen, die übrigen Stimmen lösen sich einzeln und sehr weich ab
  pad(t, notes) {
    const c = this.ctx, base = .08 / Math.sqrt(notes.length / 4); let k = 0;
    for (const [m, x] of this.voices) if (!notes.includes(m)) { const e = t + k++ * 2; x.g.gain.setValueCurveAtTime(SWELL.map(y => x.v * (1 - y)), e, 22); x.q.stop(e + 22.1); this.voices.delete(m); }
    k = 0;
    for (const m of notes) if (!this.voices.has(m)) {
      const v = base * 10 ** (-Math.max(0, m - 58) * .5 / 20);      // hohe Töne hört man deutlicher, daher leiser
      const s = t + k++ * 2, g = c.createGain(), q = c.createBufferSource(), [m0, buf] = this.sets.reduce((a, b) => Math.abs(b[0] - m) < Math.abs(a[0] - m) ? b : a);
      g.gain.setValueAtTime(0, t); g.gain.setValueCurveAtTime(SWELL.map(y => y * v), s, 16); q.buffer = buf; q.loop = true; q.playbackRate.value = 2 ** ((m - m0) / 12); q.connect(g).connect(this.pads); q.start(s, this.rnd() * 9);
      this.voices.set(m, { g, q, v });
    }
  }
  bell(t, m, v) {
    const c = this.ctx, p = c.createStereoPanner(); p.pan.value = this.rnd() * 1.4 - .7; p.connect(this.bus); p.connect(this.echo);
    for (const [k, a, len] of [[1, 1, 5], [2.003, .22, 2.6], [3.01, .07, 1.2]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = hz(m) * k; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * a, t + .03); g.gain.exponentialRampToValueAtTime(1e-5, t + len); o.connect(g).connect(p); o.start(t); o.stop(t + len + .05); }
  }
  // Plant alle Töne bis zum Zeitpunkt until
  plan(until) {
    const now = this.ctx.currentTime, far = clamp((this.lg - 7) / 20, 0, 1), R = room(this.lg).chords;
    if (this.padAt < now) this.padAt = now + .1; if (this.bellAt < now) this.bellAt = now + 16;
    while (this.padAt < until) { const hold = 32 + this.rnd() * 10; this.pad(this.padAt, R[this.i++ % R.length]); this.padAt += hold; }
    while (this.bellAt < until) {
      const j = Math.floor(this.rnd() * BELLS.length); this.bell(this.bellAt, BELLS[j], .007 + this.rnd() * .006);
      if (this.rnd() < .3) this.bell(this.bellAt + 2.4 + this.rnd() * 1.5, BELLS[(j + 2) % BELLS.length], .006);
      this.bellAt += 11 + far * 8 + this.rnd() * (10 + far * 10);
    }
    this.tone.frequency.setTargetAtTime(950 - far * 300, now, 8); this.wet.gain.setTargetAtTime(.7 + far * .35, now, 6);
  }
  fade(v, sec) { const g = this.out.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(v, t, sec / 3); }
}

// Halbe Abtastrate genügt, der höchste Ton liegt unter 5 kHz: Der lange Nachhall kostet so viel weniger Rechenzeit.
function audio() { const A = globalThis.AudioContext || globalThis.webkitAudioContext; try { return new A({ sampleRate: 24000, latencyHint: 'playback' }); } catch { return new A(); } }

// Schalter und Lautstärke, merkt sich beides. Töne beginnen erst nach einer Handlung des Nutzers, so verlangen es die Browser.
export class Player {
  constructor(store, show) {
    this.store = store; this.show = show; this.on = false; this.vol = .8; this.m = null; this.timer = 0;
    try { const s = JSON.parse(store.getItem('starspace.musik')); if (s) { this.on = s.on === true; if (s.vol >= 0 && s.vol <= 1) this.vol = s.vol; } } catch {}
    if (!(globalThis.AudioContext || globalThis.webkitAudioContext)) this.on = false;
  }
  save() { try { this.store.setItem('starspace.musik', JSON.stringify({ on: this.on, vol: this.vol })); } catch {} this.show(this); }
  set(on) { this.on = on; on ? this.play() : this.stop(); this.save(); }
  volume(v) { this.vol = clamp(v, 0, 1); if (this.m && this.on) this.m.fade(this.level, .3); this.save(); }
  get level() { return this.vol * LOUD; }
  play() {
    if (!this.on) return; clearTimeout(this.off);
    try { this.m ||= new Music(audio()); } catch (e) { console.warn('Musik nicht möglich:', e.message); this.on = false; return; }
    if (this.lg) this.m.lg = this.lg; this.m.ctx.resume().catch(() => {}); this.m.fade(this.level, 4);
    const go = () => { if (this.m.ctx.state === 'running') this.m.plan(this.m.ctx.currentTime + 3); }; clearInterval(this.timer); go(); this.timer = setInterval(go, 1000);
  }
  stop() { clearInterval(this.timer); if (!this.m) return; this.m.fade(0, 1.5); clearTimeout(this.off); this.off = setTimeout(() => this.m.ctx.suspend(), 2500); }
  depth(lg) { this.lg = lg; if (this.m) this.m.lg = lg; }
}
