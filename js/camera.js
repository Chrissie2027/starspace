// Kamera: umkreisen, frei fliegen, reisen. Position in Metern (float64), Ausrichtung als Quaternion.
import * as THREE from 'three';
import { add, sub, mul, mad, len, norm, clamp, C, smooth, dot } from './math.js';
const V = a => new THREE.Vector3(...a), RHO = 1.25, Y = new THREE.Vector3(0, 1, 0);
export const upOf = o => o?.up || [0, 1, 0];
export const lookQ = (dir, up = [0, 1, 0]) => {     // dir: vom Ziel zur Kamera
  if (Math.abs(dir[0] * up[0] + dir[1] * up[1] + dir[2] * up[2]) > .995) up = Math.abs(up[1]) > .9 ? [0, 0, -1] : [0, 1, 0];
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(V(dir), V([0, 0, 0]), V(up)));
};
export class Rig {
  constructor() {
    this.q = new THREE.Quaternion(); this.pos = [0, 0, 0]; this.mode = 'orbit'; this.focus = null; this.d = 1e8; this.dGoal = 1e8;
    this.vel = [0, 0, 0]; this.mult = 1; this.preset = 'auto'; this.spin = [0, 0]; this.trip = null; this.drift = 0; this.speed = 0; this.keys = new Set(); this.thrust = 0;
  }
  back() { const v = new THREE.Vector3(0, 0, 1).applyQuaternion(this.q); return [v.x, v.y, v.z]; }
  minD(o, fly) { if (o.id === 'human') return 3; if (o.probe) return o.r * 1.3; if (fly && o.id === 'earth') return o.r + 2; return o.body || o.star || o.hole ? o.r * 1.03 : o.r * .002 + 10; }
  set(o, d, dir) { this.focus = o; this.d = this.dGoal = d; if (dir) this.q = lookQ(dir, upOf(o)); this.mode = 'orbit'; this.trip = null; }
  travel(o, d, dir, reduce) {
    let A = this.focus, w0 = this.d;
    if (this.mode === 'fly' || !A) { w0 = this.near || 1e9; A = { pos: mad(this.pos, this.back(), -w0) }; }
    else if (this.trip) A = { pos: mad(this.pos, this.back(), -this.d) };
    const q0 = this.q.clone(), q1 = lookQ(dir || this.back(), upOf(o));
    this.trip = { A, B: o, w0, w1: d, q0, q1, t: 0, S: null, reduce }; this.focus = o; this.mode = 'orbit'; this.vel = [0, 0, 0]; this.spin = [0, 0];
    this.path(this.trip); this.trip.T = reduce ? .01 : clamp(1.6 + this.trip.S * .17, 2.2, 13);
  }
  // van Wijk & Nuij: gleichmäßig wirkender Weg aus Herauszoomen, Schwenk und Hineinzoomen
  path(T) {
    const L = T.L = len(sub(T.B.pos, T.A.pos)), { w0, w1 } = T, r2 = RHO * RHO;
    if (L < 1e-7 * Math.max(w0, w1)) { T.pure = true; T.S = Math.abs(Math.log(w1 / w0)) / RHO; return; }
    T.pure = false;
    T.r0 = -Math.asinh((w1 / w0 * w1 - w0 + r2 * r2 * L * (L / w0)) / (2 * r2 * L));
    T.r1 = -Math.asinh((w1 - w0 / w1 * w0 - r2 * r2 * L * (L / w1)) / (2 * r2 * L));
    T.S = (T.r1 - T.r0) / RHO;
  }
  stepTrip(dt) {
    const T = this.trip; T.t += dt; const x = clamp(T.t / T.T, 0, 1), k = x < .5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2;
    this.path(T); const s = k * T.S; let P;
    if (T.pure) { this.d = T.w0 * Math.pow(T.w1 / T.w0, k); P = mad(T.B.pos, sub(T.A.pos, T.B.pos), 1 - k); }
    else {
      this.d = T.w0 * Math.cosh(T.r0) / Math.cosh(RHO * s + T.r0);
      const AB = sub(T.B.pos, T.A.pos), r2 = RHO * RHO;
      if (s < T.S / 2) P = mad(T.A.pos, AB, T.w0 / r2 * Math.sinh(RHO * s) / Math.cosh(RHO * s + T.r0) / T.L);
      else { const b = T.S - s; P = mad(T.B.pos, AB, -T.w1 / r2 * Math.sinh(RHO * b) / Math.cosh(RHO * b - T.r1) / T.L); }
    }
    this.q.slerpQuaternions(T.q0, T.q1, smooth(0, .8, x));
    this.pos = mad(P, this.back(), this.d);
    if (x >= 1) { this.d = this.dGoal = T.w1; this.trip = null; }
  }
  fly() { if (this.mode !== 'fly') { this.trip = null; this.mode = 'fly'; this.vel = [0, 0, 0]; } }
  rotate(dx, dy) { this.spin[0] += dx; this.spin[1] += dy; }
  zoom(f) {
    if (this.mode === 'fly') { this.mult = clamp(this.mult / f, .02, 50); return; }
    if (this.trip || !this.focus) return;
    const m = this.minD(this.focus), s = this.focus.body || this.focus.star ? this.focus.r : 0;
    this.dGoal = clamp(s + (this.dGoal - s) * f, m, 1.6e27);
  }
  update(dt, nearest) {
    const before = this.pos; this.near = nearest.d;
    const f = 1 - Math.exp(-dt * 9), sx = this.spin[0] * f, sy = this.spin[1] * f; this.spin[0] -= sx; this.spin[1] -= sy;
    const U = V(upOf(this.focus)), X = new THREE.Vector3(1, 0, 0), qy = new THREE.Quaternion().setFromAxisAngle(this.mode === 'fly' ? X : X, this.mode === 'fly' ? sy * .8 : -sy);
    if (this.trip) this.stepTrip(dt);
    else if (this.mode === 'orbit') {
      const yaw = new THREE.Quaternion().setFromAxisAngle(U, -sx + this.drift * dt), t = this.q.clone().multiply(qy);
      const tilt = (v, k) => new THREE.Vector3(0, k ? 0 : 1, k).applyQuaternion(v).dot(U), a = tilt(t, 0), h = tilt(t, 1);
      if ((a > .02 || a > tilt(this.q, 0)) && (this.focus.id !== 'human' || h > .05 || h > tilt(this.q, 1))) this.q.copy(t);
      this.q.premultiply(yaw).normalize();
      this.d *= Math.pow(this.dGoal / this.d, 1 - Math.exp(-dt * 7));
      this.pos = mad(this.focus.pos, this.back(), this.d);
    } else {
      this.q.multiply(new THREE.Quaternion().setFromAxisAngle(Y, sx * .8)).multiply(qy);
      const K = this.keys, a = (p, n) => (K.has(p) ? 1 : 0) - (K.has(n) ? 1 : 0), roll = a('KeyQ', 'KeyE');
      if (roll) this.q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll * dt));
      this.q.normalize();
      const dir = new THREE.Vector3(a('KeyD', 'KeyA'), a('KeyR', 'KeyF'), -clamp(a('KeyW', 'KeyS') + this.thrust, -1, 1)).applyQuaternion(this.q);
      const v = this.cruise(nearest.d) * (K.has('ShiftLeft') || K.has('ShiftRight') ? 5 : 1), g = 1 - Math.exp(-dt * 4), go = dir.lengthSq() > 0;
      const want = [dir.x * v, dir.y * v, dir.z * v];
      if (go || len(this.vel) > v * .001) this.vel = add(mul(this.vel, 1 - g), mul(want, g)); else this.vel = [0, 0, 0];
      this.pos = mad(this.pos, this.vel, dt);
      if (len(this.pos) > 1.6e27) this.pos = mul(norm(this.pos), 1.6e27);
      const o = nearest.o; if (o && (o.body || o.star || o.hole)) { const r = sub(this.pos, o.pos), l = len(r), m = this.minD(o, true); if (l < m) this.pos = mad(o.pos, norm(r), m); }
    }
    this.speed = this.mode === 'fly' ? len(this.vel) : dt > 0 ? len(sub(this.pos, before)) / dt : 0;
  }
  // Drehung des Bodens mitmachen: Winkel um eine Achse durch den Punkt c
  carry(axis, angle, c, moved) {
    const R = new THREE.Quaternion().setFromAxisAngle(V(axis), angle); this.q.premultiply(R); if (this.trip) { this.trip.q0.premultiply(R); this.trip.q1.premultiply(R); }
    if (moved) { const v = V(sub(this.pos, c)).applyQuaternion(R); this.pos = [c[0] + v.x, c[1] + v.y, c[2] + v.z]; }
  }
  cruise(d) { return this.preset === 'light' ? C : this.preset === 'voyager' ? 16900 : Math.min(d, 6e25) * .7 * this.mult; }
}
