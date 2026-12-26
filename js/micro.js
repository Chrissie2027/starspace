// Nahansicht in Metern: Boden rund um den Menschen, der Mensch selbst und die Raumsonden.
import * as THREE from 'three';
import { sub, mul, add, len, norm, dot, smooth, cross, D2R } from './math.js';
import { PLACE } from './catalog.js';
const LD = ['#include <common>\n#include <logdepthbuf_pars_vertex>\n', '\n#include <logdepthbuf_vertex>\n', '#include <common>\n#include <logdepthbuf_pars_fragment>\n', '\n#include <logdepthbuf_fragment>\n'];
const TILES = [160, 700, 3000, 11000, 60000, 260000, 1100000], R = 6371000, SKY = [.55, .71, .87];
const SUN = [.55, .75, .5];      // muss zu tools/build_human.mjs passen (Schattenbild)
const V = a => new THREE.Vector3(...a), bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;

// Einfache Körper aus Grundformen: [Geometrie, Farbe, Position, Drehung, Streckung]
function build(parts) {
  const P = [], C = [], I = [];
  for (const [g, c, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]] of parts) {
    g.applyMatrix4(new THREE.Matrix4().compose(V(p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), V(s))); const b = P.length / 3, a = g.attributes.position;
    P.push(...a.array); for (let i = 0; i < a.count; i++) C.push(...c.map(v => v * 255)); if (g.index) I.push(...Array.from(g.index.array, i => i + b)); else for (let i = 0; i < a.count; i++) I.push(b + i); g.dispose();
  }
  return geo(new Float32Array(P), new Uint8Array(C), new Uint16Array(I), false);
}
function geo(p, c, i, n) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3, n)); g.setAttribute('color', new THREE.BufferAttribute(c, 3, true)); g.setIndex(new THREE.BufferAttribute(i, 1)); return g; }
const cyl = (a, b, h, n = 24, open = false) => new THREE.CylinderGeometry(a, b, h, n, 1, open), box = (x, y, z) => new THREE.BoxGeometry(x, y, z);

const horizons = () => { const gold = [.82, .58, .2], white = [.88, .88, .86], dark = [.13, .13, .14]; const bowl = new THREE.LatheGeometry(Array.from({ length: 14 }, (_, i) => new THREE.Vector2(i / 13 * 1.05, (i / 13) ** 2 * .32)), 40);
  return build([[cyl(1.15, 1.15, .68, 3), gold, [0, 0, 0], [0, .5, 0]], [bowl, white, [0, .5, 0]], [cyl(.12, .3, .2), white, [0, .42, 0]], [cyl(.02, .02, .8, 8), white, [.35, .95, 0], [0, 0, .4]], [cyl(.02, .02, .8, 8), white, [-.35, .95, 0], [0, 0, -.4]], [cyl(.13, .13, .1), white, [0, 1.3, 0]],
    [cyl(.15, .15, 1.1, 16), dark, [1.55, -.05, 0], [0, 0, Math.PI / 2]], ...[0, 1, 2, 3].map(i => [box(1.1, .62, .02), dark, [1.55, -.05, 0], [i * Math.PI / 4, 0, 0]]), [cyl(.16, .16, .5), dark, [-.8, 0, .45], [Math.PI / 2, 0, 0]]]); };

export class Micro {
  constructor(cat, loader) {
    this.cat = cat; this.scene = new THREE.Scene(); this.sky = 0; this.ground = []; this.loader = loader; const h = cat.by.human;
    TILES.forEach((w, k) => {
      const N = 48, p = [], uv = [], nr = [], ix = [], dy = w / 111195 / 2, dx = dy / Math.cos(PLACE.lat * D2R), la0 = PLACE.lat * D2R;
      for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
        const u = i / N, v = j / N, la = (PLACE.lat + (v * 2 - 1) * dy) * D2R, dl = (u * 2 - 1) * dx * D2R, s2 = 2 * Math.sin(dl / 2) ** 2, da = la - la0;
        const e = Math.cos(la) * Math.sin(dl), n = Math.sin(da) + Math.sin(la0) * Math.cos(la) * s2, q = -2 * Math.sin(da / 2) ** 2 - Math.cos(la0) * Math.cos(la) * s2;     // Ost, Nord, Oben ohne Auslöschung
        p.push(e * R, n * R, q * R); nr.push(e, n, 1 + q); uv.push(u, v); if (i < N && j < N) { const a = j * (N + 1) + i; ix.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { map: { value: null }, a: { value: 0 }, haze: { value: 0 }, lum: { value: 1 }, sky: { value: V(SKY) } },
        vertexShader: 'varying vec2 u;varying vec3 v,n;void main(){u=uv;vec4 p=modelMatrix*vec4(position,1.);v=p.xyz;n=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*p;}',
        fragmentShader: `uniform sampler2D map;uniform float a,haze,lum;uniform vec3 sky;varying vec2 u;varying vec3 v,n;void main(){if(dot(n,v)>0.)discard;vec2 e=min(u,1.-u);float f=smoothstep(0.,${k > 5 ? '.3' : '.14'},min(e.x,e.y))*a;
          vec3 c=texture2D(map,u).rgb*lum;c=mix(c,sky,(1.-exp(-length(v)/30000.))*haze);gl_FragColor=vec4(c,f);}` }));
      m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; m.renderOrder = -k; this.scene.add(m); this.ground.push(m);
    });
    this.mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { sun: { value: new THREE.Vector3() }, amb: { value: .16 } },
      vertexShader: LD[0] + 'attribute vec3 color;varying vec3 c,v;void main(){c=color;vec4 p=modelMatrix*vec4(position,1.);v=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;' + LD[1] + '}',
      fragmentShader: LD[2] + 'uniform vec3 sun;uniform float amb;varying vec3 c,v;void main(){' + LD[3] + 'vec3 n=normalize(cross(dFdx(v),dFdy(v))),e=-normalize(v);if(dot(n,e)<0.)n=-n;float l=max(dot(n,sun),0.),s=pow(max(dot(n,normalize(sun+e)),0.),30.);vec3 k=pow(c,vec3(.75));gl_FragColor=vec4(k*(amb+l*.95)+s*.35*k+pow(1.-max(dot(n,e),0.),3.)*amb*.5,1.);}' });
    const mk = (g, m = this.mat.clone()) => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; x.matrixAutoUpdate = false; x.visible = false; this.scene.add(x); return x; };
    this.makeHuman(mk);
    // axis: Richtung der Antenne im Modell, bei James Webb die Seite des Sonnenschilds
    this.craft = { voyager1: { m: 'voyager', axis: [0, 1, 0] }, voyager2: { m: 'voyager', axis: [0, 1, 0] }, pioneer10: { m: 'pioneer', axis: [0, 0, -1] }, jwst: { m: 'jwst', axis: [0, -1, 0], sun: true }, newhorizons: { axis: [0, 1, 0], mesh: mk(horizons()), size: 1 } }; this.mk = mk;
  }
  // Mensch: Modell aus Microsoft Rocketbox, aufbereitet von tools/build_human.mjs
  makeHuman(mk) {
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.shade = mk(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { map: { value: null } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform sampler2D map;varying vec2 u;void main(){gl_FragColor=vec4(.02,.04,.05,.62*texture2D(map,u).a);}' }));
    this.shade.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-2.2, 0, -2.2, .8, 0, -2.2, .8, 0, .8, -2.2, 0, .8], 3)); this.shade.geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); this.shade.geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.human = mk(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: { map: { value: null }, bump: { value: null }, sun: { value: new THREE.Vector3() }, up: { value: new THREE.Vector3() }, k: { value: 0 } },
      vertexShader: LD[0] + 'attribute vec3 delta;uniform float k;varying vec3 n,v;varying vec2 u;void main(){u=uv;n=mat3(modelMatrix)*normal;vec4 p=modelMatrix*vec4(position*2.+delta*k*.25,1.);v=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;' + LD[1] + '}',
      fragmentShader: LD[2] + `uniform sampler2D map,bump;uniform vec3 sun,up;varying vec3 n,v;varying vec2 u;void main(){${LD[3]}
        vec4 c=texture2D(map,u);bool hair=u.y>.5;if(hair&&c.a<.35)discard;
        vec3 N=normalize(n),e=-normalize(v),a=dFdx(v),b=dFdy(v);vec2 s=dFdx(u),t=dFdy(u);
        if(!hair){vec3 T=cross(b,N)*s.x+cross(N,a)*t.x,B=cross(b,N)*s.y+cross(N,a)*t.y;float m=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20));vec3 q=texture2D(bump,u).xyz*2.-1.;q.y=-q.y;N=normalize(T*m*q.x+B*m*q.y+N*max(q.z,.2));}
        if(dot(N,e)<-.2)N=-N;
        float l=clamp((dot(N,sun)+.25)/1.25,0.,1.),h=.5+.5*dot(N,up);if(hair){l=.5;h=.8;}vec3 k=pow(c.rgb,vec3(2.2));if(hair||(u.x>.5&&dot(c.rgb,vec3(1.))<.75))k=k*(hair?2.6:2.)+vec3(.01,.007,.005);
        vec3 o=k*(vec3(1.5,1.42,1.28)*l+mix(vec3(.2,.24,.16),vec3(.42,.5,.62),h))+pow(max(dot(N,normalize(sun+e)),0.),24.)*.035*l;
        gl_FragColor=vec4(pow(o,vec3(1./2.2)),hair?smoothstep(.35,.75,c.a):1.);}` }));
    this.shade.renderOrder = 1; this.human.renderOrder = 2;
  }
  loadHuman(D) {
    const g = this.human.geometry, set = (n, a, c) => g.setAttribute(n, new THREE.BufferAttribute(a, c, true)); set('position', new Int16Array(bytes(D.p)), 3); set('delta', new Int16Array(bytes(D.d)), 3); set('normal', new Int8Array(bytes(D.n)), 3); set('uv', new Uint16Array(bytes(D.u)), 2); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(D.i)), 1));
    const tex = (f, m, k) => new Promise((ok, no) => this.loader.load(`textures/${f}`, t => { t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.needsUpdate = true; m.material.uniforms[k].value = t; ok(); }, undefined, no));
    return Promise.all([tex('human.webp', this.human, 'map'), tex('human_normal.webp', this.human, 'bump'), tex('human_shadow.png', this.shade, 'map')]);
  }
  addModels(D) { const G = {}; for (const [k, d] of Object.entries(D)) G[k] = geo(new Int16Array(bytes(d.p)), new Uint8Array(bytes(d.c)), d.big ? new Uint32Array(bytes(d.i)) : new Uint16Array(bytes(d.i)), true); for (const [id, c] of Object.entries(this.craft)) if (c.m) { c.mesh = this.mk(G[c.m]); c.size = this.cat.by[id].r; } }
  loadGround() { return Promise.all(this.ground.map((m, k) => new Promise((ok, no) => this.loader.load(`textures/ground${k}.jpg`, t => { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; m.material.uniforms.map.value = t; ok(); }, undefined, no)))); }
  // Liefert, wie hell der Taghimmel über der Kamera ist (0..1)
  update(cam) {
    const { by } = this.cat, h = by.human, e = by.earth, off = sub(h.pos, cam), d = len(off), alt = len(sub(cam, e.pos)) - e.r, foot = sub(off, mul(h.up, h.r)); let any = false;
    this.sky = d < 4e5 ? 1 - smooth(9e3, 9e4, alt) : 0; const a = d < 1.2e7 ? 1 - smooth(1.2e6, 6e6, alt) : 0, day = smooth(-.1, .2, dot(h.up, norm(mul(e.pos, -1)))), lum = 1 - (1 - (.12 + .88 * day)) * smooth(1e5, 1.5e6, alt);
    this.ground.forEach((m, k) => { const u = m.material.uniforms; m.visible = a > 0 && !!u.map.value && d < TILES[k] * 60; if (!m.visible) return; any = true; u.a.value = k > 4 ? a : Math.min(a, 1 - smooth(TILES[k] * 20, TILES[k] * 60, d)); u.haze.value = this.sky * .85 * (1 - .75 * smooth(3e3, 3e4, alt)); u.lum.value = lum; m.matrix.makeBasis(V(h.east), V(h.north), V(h.up)).setPosition(...foot); });
    this.human.visible = this.shade.visible = d < 6000 && !!this.human.geometry.index; if (this.human.visible) {
      any = true; const f = norm(add(mul(h.north, -1), mul(h.east, -.12))), x = cross(h.up, f), M = this.human.matrix.makeBasis(V(x), V(h.up), V(f)).setPosition(...foot); this.shade.matrix.copy(M);
      const u = this.human.material.uniforms; u.sun.value.set(...SUN).normalize().transformDirection(M); u.up.value.set(...h.up); u.k.value = this.still ? 0 : .5 - .5 * Math.cos(performance.now() / 1900);
    }
    for (const [id, c] of Object.entries(this.craft)) { if (!c.mesh) continue; const o = by[id], r = sub(o.pos, cam), q = len(r); c.mesh.visible = q < 6e4; if (!c.mesh.visible) continue; any = true;
      const s = norm(mul(o.pos, -1)), to = c.sun ? s : norm(sub(e.pos, o.pos)); c.mesh.matrix.compose(V(r), new THREE.Quaternion().setFromUnitVectors(V(c.axis), V(to)), V([c.size, c.size, c.size])); c.mesh.material.uniforms.sun.value.set(...s); if (c.sun) c.mesh.material.uniforms.amb.value = .6; }
    this.active = any; return this.sky;
  }
}
export { SKY };
