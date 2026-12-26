// Lichtflug: von der Sonnenoberfläche zur Erde, in echter Zeit oder gerafft.
import { C, AU, len, mul, norm } from './math.js';
export class LightRide {
  constructor(cat) { this.cat = cat; this.t = .2; this.speed = 1; this.done = false; this.r = 1; }
  get total() { const { sun, earth } = this.cat.by; return (len(earth.pos) - sun.r - earth.r) / C; }           // Sekunden
  get dir() { return norm(this.cat.by.earth.pos); }
  get pos() { return mul(this.dir, this.cat.by.sun.r + C * Math.min(this.t, this.total)); }
  step(dt) { if (this.done) return false; this.t += dt * this.speed; if (this.t < this.total) return false; this.t = this.total; this.done = true; return true; }
  marks() { const { sun, mercury, venus } = this.cat.by; return [['Bahn des Merkur', (mercury.el.a - sun.r) / C], ['Bahn der Venus', (venus.el.a - sun.r) / C], ['Erde', this.total]]; }
}
export const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
