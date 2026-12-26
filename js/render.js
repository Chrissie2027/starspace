// Alles Sichtbare. Drei Ebenen mit eigenen Einheiten (Mpc, pc, 1000 km), jeweils relativ zur Kamera im Nullpunkt.
import * as THREE from 'three';
import { AU, LY, PC, KPC, MPC, EDGE, EPOCH, GC, GX, GY, GZ, D2R, add, sub, mul, mad, len, norm, dot, cross, clamp, smooth, solveE, onOrbit } from './math.js';
import { bodyAxes, cloudDrift } from './catalog.js';
import { Micro, SKY } from './micro.js';

const U = 1e6, HEAD = '#include <common>\n#include <logdepthbuf_pars_vertex>\n', FHEAD = '#include <common>\n#include <logdepthbuf_pars_fragment>\n';
const mat = o => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, ...o });
const ADD = THREE.AdditiveBlending;
const rand = (s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; })(7);
const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());
const buf = (o, n = 0) => { const g = new THREE.BufferGeometry(); for (const [k, [a, s]] of Object.entries(o)) g.setAttribute(k, new THREE.BufferAttribute(a, s)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity); return g; };
const starColor = ci => {        // B-V nach Temperatur (Ballesteros), dann angenäherte Farbe
  const t = 4600 * (1 / (.92 * ci + 1.7) + 1 / (.92 * ci + .62)) / 100;
  const r = t <= 66 ? 255 : 329.7 * (t - 60) ** -.1332, g = t <= 66 ? 99.47 * Math.log(t) - 161.1 : 288.1 * (t - 60) ** -.0755, b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5 * Math.log(t - 10) - 305;
  return [r, g, b].map(v => clamp(v, 0, 255) / 255);
};
const DOT = 'float r=length(gl_PointCoord-.5)*2.; if(r>1.) discard;';

export class Universe {
  constructor(canvas, cat) {
    this.cat = cat; this.tex = {}; this.loader = new THREE.TextureLoader(); this.dyn = [];
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
    r.autoClear = false; r.setClearColor(0x000000, 1);
    this.cam = new THREE.PerspectiveCamera(50, 1, 1e-6, 1e13);
    this.far = new THREE.Scene(); this.mid = new THREE.Scene(); this.near = new THREE.Scene();
    this.dpr = 1; this.makeSky(); this.makeEdge(); this.makeGalaxies(); this.makeShells(); this.makeBodies(); this.makeOrbits(); this.makeBeacons(); this.makeNews(); this.micro = new Micro(cat, this.loader);
  }
  resize(w, h) {
    this.dpr = Math.min(devicePixelRatio || 1, 1.75) * (this.q ??= 1); this.r.setPixelRatio(this.dpr); this.r.setSize(w, h, false);
    this.w = w; this.h = h; this.cam.aspect = w / h; this.cam.fov = w < h ? 62 : 50; this.cam.updateProjectionMatrix();
    this.ppr = h / 2 / Math.tan(this.cam.fov * D2R / 2);       // CSS-Pixel pro Bogenmaß (Bildmitte)
  }
  load(name, file) { return new Promise((ok, no) => this.loader.load(`textures/${file}`, t => { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping; this.tex[name] = t; ok(t); }, undefined, no)); }

  async fineSky(file) {
    if (this.r.capabilities.maxTextureSize < 8192 || !globalThis.createImageBitmap) return;
    const a = await fetch(`textures/${file}`); if (!a.ok) throw Error(`${file}: ${a.status}`);
    const t = new THREE.Texture(await createImageBitmap(await a.blob(), { imageOrientation: 'flipY' })); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true;
    this.r.initTexture(t); t.image.close(); const old = this.tex.sky; this.tex.sky = t; this.setTextures(); old?.dispose();
  }

  // --- Himmel von innen: Milchstraßenpanorama ---
  makeSky() {
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 48), mat({
      side: THREE.BackSide, depthTest: false, blending: ADD, uniforms: { map: { value: null }, k: { value: 0 } },
      vertexShader: 'varying vec2 u; void main(){u=uv; gl_Position=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.);}',
      // von innen gesehen: Länge wächst nach links, l=0 in der Bildmitte
      fragmentShader: 'uniform sampler2D map;uniform float k;varying vec2 u;void main(){vec3 c=texture2D(map,vec2(1.-u.x,u.y)).rgb;gl_FragColor=vec4(c*c*k*1.15+c*k*.12,1.);}' }));
    this.sky.matrixAutoUpdate = false; this.sky.matrix.makeBasis(new THREE.Vector3(...GX), new THREE.Vector3(...GZ), new THREE.Vector3(...mul(GY, -1)));
    this.sky.frustumCulled = false; this.sky.renderOrder = -5; this.sky.visible = false; this.far.add(this.sky);
  }
  makeEdge() {
    const m = side => { const x = new THREE.Mesh(new THREE.SphereGeometry(EDGE / MPC, 128, 64), mat({
      side, depthTest: false, blending: ADD, uniforms: { map: { value: null }, k: { value: 0 }, inside: { value: 0 } },
      vertexShader: 'varying vec2 u;varying vec3 n,v;void main(){u=uv;vec4 p=modelMatrix*vec4(position,1.);n=normalize(mat3(modelMatrix)*normal);v=normalize(p.xyz*1e-4);gl_Position=projectionMatrix*viewMatrix*p;}',
      fragmentShader: 'uniform sampler2D map;uniform float k,inside;varying vec2 u;varying vec3 n,v;void main(){vec3 c=texture2D(map,vec2(1.-u.x,u.y)).rgb;float f=1.-abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(c*k*mix(.10+.95*f*f*f,.34,inside),1.);}' }));
      x.matrixAutoUpdate = false; x.frustumCulled = false; x.visible = false; this.far.add(x); return x; };
    this.edge = [m(THREE.BackSide), m(THREE.FrontSide)];
  }
  // --- Punktwolken aus Katalogen ---
  addStars(rows) {
    const n = rows.length, p = new Float32Array(n * 3), c = new Float32Array(n * 3), m = new Float32Array(n);
    rows.forEach((r, i) => { p.set(r.slice(0, 3), i * 3); m[i] = r[3]; c.set(starColor(r[4]), i * 3); });
    this.stars = new THREE.Points(buf({ position: [p, 3], color: [c, 3], mag: [m, 1] }), mat({
      depthTest: false, blending: ADD, uniforms: { off: { value: new THREE.Vector3() }, dpr: { value: 1 }, k: { value: 1 } },
      vertexShader: `attribute vec3 color;attribute float mag;uniform vec3 off;uniform float dpr,k;varying vec4 c;
      void main(){vec3 q=position+off;float d=max(length(q),1e-7);float m=mag+5.*log(d)/2.302585-5.;float a=clamp((8.6-m)/5.,0.,1.);
      gl_PointSize=clamp(1.3+(5.2-m)*.62,1.35,8.)*dpr;c=vec4(mix(vec3(1.),color,.85),a*k);gl_Position=a<=.0?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(q,1.);}`,
      fragmentShader: `varying vec4 c;void main(){${DOT}float s=1.-r;gl_FragColor=vec4(c.rgb*c.a*(s*s*1.4+smoothstep(.45,.1,r)),1.);}` }));
    this.stars.frustumCulled = false; this.mid.add(this.stars);
  }
  addGalaxies(rows) {
    const n = rows.length, p = new Float32Array(n * 3), c = new Float32Array(n * 3), m = new Float32Array(n);
    rows.forEach((r, i) => { p.set(r.slice(0, 3), i * 3); m[i] = r[3]; const h = rand() * .15; c.set(r[4] ? [.72 + h, .82, 1] : [1, .82, .62 + h], i * 3); });
    this.gals = new THREE.Points(buf({ position: [p, 3], color: [c, 3], mag: [m, 1] }), mat({
      depthTest: false, blending: ADD, uniforms: { off: { value: new THREE.Vector3() }, dpr: { value: 1 }, k: { value: 1 }, lim: { value: 17 }, ppr: { value: 900 } },
      vertexShader: `attribute vec3 color;attribute float mag;uniform vec3 off;uniform float dpr,k,lim,ppr;varying vec4 c;
      void main(){vec3 q=position+off;float d=max(length(q),1e-6);float m=mag+5.*log(d)/2.302585+25.;float a=clamp((lim-m)/5.,0.,1.);
      float size=.012*pow(10.,-.2*(mag+20.5))*ppr/d;gl_PointSize=clamp(max(1.3+(lim-4.-m)*.4,size*1.5),1.5,26.)*dpr;
      a*=smoothstep(.02,.2,d);c=vec4(color,a*k);gl_Position=a<=.0?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(q,1.);}`,
      fragmentShader: `varying vec4 c;void main(){${DOT}float s=1.-r;gl_FragColor=vec4(c.rgb*c.a*(s*s*.8+.5*exp(-r*r*14.)),1.);}` }));
    this.gals.frustumCulled = false; this.far.add(this.gals);
  }
  addDeep(rows) {
    const n = rows.length, p = new Float32Array(n * 3), t = new Float32Array(n);
    rows.forEach((r, i) => { p.set(r.slice(0, 3), i * 3); t[i] = r[3]; });
    this.deep = new THREE.Points(buf({ position: [p, 3], kind: [t, 1] }), mat({
      depthTest: false, blending: ADD, uniforms: { off: { value: new THREE.Vector3() }, dpr: { value: 1 }, k: { value: 1 }, view: { value: 1000 } },
      vertexShader: `attribute float kind;uniform vec3 off;uniform float dpr,k,view;varying vec4 c;
      void main(){vec3 q=position+off;float d=length(q*1e-3)*1e3+1e-3;float f=clamp(view/d,.25,2.2);
      gl_PointSize=clamp((kind>.5?2.3:1.9)*f,1.4,5.)*dpr;float z=clamp(length(position*1e-3)/3.4,0.,1.);
      vec3 g=mix(vec3(.72,.85,1.),vec3(1.,.62,.4),z);c=vec4(kind>.5?vec3(.62,.7,1.):g,k*clamp(.45*f+.15,0.,1.)*mix(.16,1.,smoothstep(.15,1.3,length(position*1e-3))));
      gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);}`,
      fragmentShader: `varying vec4 c;void main(){${DOT}gl_FragColor=vec4(c.rgb*c.a*(1.-r*r),1.);}` }));
    this.deep.frustumCulled = false; this.far.add(this.deep);
  }
  addAsteroids(rows) {
    const n = rows.length, A = new Float32Array(n * 3), B = new Float32Array(n * 3), k = new Float32Array(n);
    rows.forEach((r, i) => { A.set([r[0], r[1], r[2] * D2R], i * 3); B.set([r[3] * D2R, r[4] * D2R, r[5] * D2R], i * 3); k[i] = r[6]; });
    this.ast = new THREE.Points(buf({ position: [A, 3], ang: [B, 3], kind: [k, 1] }), mat({
      depthTest: true, blending: ADD, uniforms: { off: { value: new THREE.Vector3() }, dpr: { value: 1 }, k: { value: 1 }, t: { value: 0 } },
      vertexShader: HEAD + `attribute vec3 ang;attribute float kind;uniform vec3 off;uniform float dpr,k,t;varying float al;
      void main(){float a=position.x,e=position.y,i=position.z;float M=mod(ang.z+.01720209895*t/(a*sqrt(a)),6.2831853);float E=M+e*sin(M);
      for(int j=0;j<5;j++)E-=(E-e*sin(E)-M)/(1.-e*cos(E));vec2 o=a*vec2(cos(E)-e,sqrt(1.-e*e)*sin(E));
      float cw=cos(ang.y),sw=sin(ang.y),cn=cos(ang.x),sn=sin(ang.x),ci=cos(i);vec2 p=vec2(cw*o.x-sw*o.y,sw*o.x+cw*o.y);
      vec3 w=vec3(cn*p.x-sn*ci*p.y,sn*p.x+cn*ci*p.y,sin(i)*p.y);vec3 q=(vec3(w.x,w.z,-w.y)+off)*149597.87;
      al=k*(kind>.5?.75:.5);gl_PointSize=(kind>.5?1.8:1.5)*dpr;gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
      #include <logdepthbuf_vertex>
      }`,
      fragmentShader: FHEAD + `varying float al;void main(){
      #include <logdepthbuf_fragment>
      gl_FragColor=vec4(vec3(.8,.76,.7)*al,1.);}` }));
    this.ast.frustumCulled = false; this.near.add(this.ast);
  }
  // --- Galaxien aus Teilchen ---
  cloudMat() {
    return mat({ depthTest: false, blending: ADD, uniforms: { off: { value: new THREE.Vector3() }, rot: { value: new THREE.Matrix3() }, s: { value: 1 }, px: { value: 900 }, k: { value: 1 } },
      vertexShader: `attribute vec4 color;uniform vec3 off;uniform mat3 rot;uniform float s,px,k;varying vec3 c;
      void main(){vec3 q=rot*position*s+off;float d=max(length(q),1e-9);float raw=color.a*s*px/d;float z=clamp(raw,1.6,72.);
      float f=raw/z;float a=k*(raw<1.6?max(f*f,.05):1.)*smoothstep(150.,60.,raw)*.999;c=color.rgb*a;gl_PointSize=z;gl_Position=a<=0.?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(q,1.);}`,
      fragmentShader: `varying vec3 c;void main(){${DOT}float t=1.-r*r;gl_FragColor=vec4(c*t*t,1.);}` });
  }
  makeGalaxies() {
    const make = (n, f) => { const p = new Float32Array(n * 3), c = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const [a, b] = f(i / n); p.set(a, i * 3); c.set(b, i * 4); } return buf({ position: [p, 3], color: [c, 4] }); };
    const tint = (c, k, s) => [c[0] * k, c[1] * k, c[2] * k, s];
    const spiral = make(30000, u => {
      if (u < .24) { const r = Math.abs(gauss()) * .11, a = rand() * 6.283, z = gauss() * .045 * Math.exp(-r * 4); return [[r * Math.cos(a), r * Math.sin(a), z], tint([1, .78, .5], .007 + r * .07, .05)]; }
      const r = Math.min(1.15, .1 - Math.log(1 - rand() * .97) * .27), arm = rand() < .72;
      const a = arm ? Math.log(r / .1) / Math.tan(15 * D2R) + (rand() < .5 ? 0 : Math.PI) + gauss() * .27 : rand() * 6.283, hot = arm && rand() < .07;
      return [[r * Math.cos(a), r * Math.sin(a), gauss() * .012], hot ? tint([1, .4, .55], .22, .024) : arm ? tint([.55, .72, 1], .004 + .125 * Math.min(r, .9), .036) : tint([.95, .8, .65], .008 + .04 * r, .06)];
    });
    const ell = make(12000, () => { const r = Math.min(1.4, .02 + .16 * Math.pow(rand(), -.55) - .15), a = rand() * 6.283, z = rand() * 2 - 1, q = Math.sqrt(1 - z * z); return [[r * q * Math.cos(a), r * q * Math.sin(a) * .85, r * z * .8], tint([1, .8, .56], .014 + .05 * r, .07)]; });
    const irr = make(10000, u => { const bar = u < .45; const x = gauss() * (bar ? .33 : .42), y = gauss() * (bar ? .09 : .36) + .1 * Math.sin(x * 5); return [[x, y, gauss() * .08], rand() < .06 ? tint([1, .4, .6], .4, .04) : tint(bar ? [1, .88, .75] : [.65, .78, 1], .13, .045)]; });
    const geo = { spiral, ell, irr }; this.models = [];
    for (const o of this.cat.list) if (o.galaxy) {
      const m = new THREE.Points(geo[o.galaxy], this.cloudMat()), b = o.basis; m.material.uniforms.rot.value.set(b[0][0], b[1][0], b[2][0], b[0][1], b[1][1], b[2][1], b[0][2], b[1][2], b[2][2]);
      m.frustumCulled = false; m.userData = o; this.far.add(m); this.models.push(m);
    }
  }
  // Andromeda: echte Aufnahmen, auf die Scheibe zurückgerechnet (tools/build_andromeda.py). Bild rechts = Südwest, oben = Nordwest
  addAndromeda(tex) {
    const m = this.models.find(x => x.userData.id === 'm31'), N = 1024, H = 1.05, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(tex.image, 0, 0, N, N);
    const px = g.getImageData(0, 0, N, N).data, n = 60000, B = 9000, p = new Float32Array(n * 3), c = new Float32Array(n * 4); let i = 0, guard = 0;
    for (; i < B; i++) { const r = .012 + Math.abs(gauss()) ** 1.6 * .075, a = rand() * 6.283, z = rand() * 2 - 1, q = Math.sqrt(1 - z * z); p.set([r * q * Math.cos(a), r * q * Math.sin(a), r * z * .68], i * 3); const f = .011 + r * .06; c.set([f, f * .8, f * .54, .034], i * 4); }
    while (i < n && guard++ < 8e6) {
      const u = rand(), v = rand(), k = ((v * N | 0) * N + (u * N | 0)) * 4, L = (px[k] + px[k + 1] + px[k + 2]) / 765; if (rand() > L ** 1.6 * 1.4) continue;
      const f = (rand() < .03 ? .8 : .1 + .16 * L) / Math.max(px[k], px[k + 1], px[k + 2], 1); p.set([(.5 - u) * 2 * H, (v - .5) * 2 * H, gauss() * .008], i * 3); c.set([px[k] * f, px[k + 1] * f, px[k + 2] * f, .0035 + rand() * .003], i * 4); i++;
    }
    m.geometry = buf({ position: [p.subarray(0, i * 3), 3], color: [c.subarray(0, i * 4), 4] });
    const geo = buf({ position: [new Float32Array([-H, -H, 0, H, -H, 0, H, H, 0, -H, H, 0]), 3], uv: [new Float32Array([1, 1, 0, 1, 0, 0, 1, 0]), 2] }); geo.setIndex([0, 1, 2, 0, 2, 3]); const U = m.material.uniforms; tex.anisotropy = 16;
    this.m31 = new THREE.Mesh(geo, mat({ depthTest: false, blending: ADD, side: THREE.DoubleSide, uniforms: { map: { value: tex }, off: U.off, rot: U.rot, s: U.s, k: U.k },
      vertexShader: 'uniform vec3 off;uniform mat3 rot;uniform float s;varying vec2 u;varying vec3 v,n;void main(){u=uv;n=rot*vec3(0.,0.,1.);v=rot*position*s+off;gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);}',
      fragmentShader: 'uniform sampler2D map;uniform float k;varying vec2 u;varying vec3 v,n;void main(){float e=abs(dot(normalize(v),normalize(n)));gl_FragColor=vec4(texture2D(map,u).rgb*k*smoothstep(0.,.12,e),1.);}' }));
    this.m31.frustumCulled = false; this.far.add(this.m31); this.m31.userData = m;
  }
  // Milchstraße: Teilchen nach der Helligkeit der NASA/JPL-Karte verteilt
  addMilkyWay(tex) {
    const N = 1536, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(tex.image, 0, 0, N, N); tex.anisotropy = 16;
    const px = g.getImageData(0, 0, N, N).data, W = 43000, n = 90000, B = 7000, p = new Float32Array(n * 3), c = new Float32Array(n * 4); let i = 0, guard = 0;
    // Verdickung in der Mitte: weiche, schwache Lichtflecken, ein abgeflachter Ball um das Zentrum
    for (; i < B; i++) { const r = 250 + Math.abs(gauss()) ** 1.4 * 1250, a = rand() * 6.283, z = rand() * 2 - 1, q = Math.sqrt(1 - z * z), f = .004 + r * 9e-6; p.set([r * q * Math.cos(a), r * q * Math.sin(a), r * z * .75], i * 3); c.set([f, f * .8, f * .54, 420], i * 4); }
    while (i < n && guard++ < 6e6) {
      const u = rand(), v = rand(), k = ((v * N | 0) * N + (u * N | 0)) * 4, L = (px[k] + px[k + 1] + px[k + 2]) / 765;
      if (rand() > Math.pow(L, 2.2) * 2.2) continue;
      const y = -(u - .5) * W, x = -(v - .5) * W, R = Math.hypot(x, y), bulge = Math.exp(-((R / 2300) ** 2)), z = gauss() * (110 + 500 * bulge) * (rand() < .1 ? 2.4 : 1);
      p.set([x, y, z], i * 3);
      const m = Math.max(px[k], px[k + 1], px[k + 2], 1), sat = q => (q / m) ** 1.4, q = rand() < .03 ? .75 : .1 + .2 * L;        // viele feine Sterne, wenige helle
      const warm = [1, .8, .56]; c.set([0, 1, 2].map(j => (sat(px[k + j]) * (1 - bulge * .7) + warm[j] * bulge * .7) * q).concat(38 + 34 * rand()), i * 4); i++;
    }
    this.mw = new THREE.Points(buf({ position: [p.subarray(0, i * 3), 3], color: [c.subarray(0, i * 4), 4] }), this.cloudMat());
    this.mw.material.uniforms.rot.value.set(GX[0], GY[0], GZ[0], GX[1], GY[1], GZ[1], GX[2], GY[2], GZ[2]); this.mw.frustumCulled = false; this.mid.add(this.mw);
    const h = W / 2, v = (a, b) => add(mul(GX, a), mul(GY, b)), q = [v(h, h), v(h, -h), v(-h, h), v(-h, -h)];
    const geo = buf({ position: [new Float32Array(q.flat()), 3], uv: [new Float32Array([0, 1, 1, 1, 0, 0, 1, 0]), 2] }); geo.setIndex([0, 2, 1, 1, 2, 3]);
    this.disc = new THREE.Mesh(geo, mat({ depthTest: false, blending: ADD, side: THREE.DoubleSide, uniforms: { map: { value: tex }, off: { value: new THREE.Vector3() }, n: { value: new THREE.Vector3(...GZ) }, k: { value: 1 } },
      vertexShader: 'uniform vec3 off;varying vec2 u;varying vec3 v;void main(){u=uv;v=position+off;gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);}',
      fragmentShader: 'uniform sampler2D map;uniform vec3 n;uniform float k;varying vec2 u;varying vec3 v;void main(){vec3 c=texture2D(map,u).rgb;float d=length(v);float f=smoothstep(.03,.45,abs(dot(v/d,n)))*smoothstep(400.,4000.,d);float e=smoothstep(.5,.36,length(u-.5));gl_FragColor=vec4(pow(c,vec3(1.45))*f*e*k,1.);}' }));
    this.disc.frustumCulled = false; this.mid.add(this.disc);
  }
  // --- Oortsche Wolke und Funkblase ---
  makeShells() {
    const n = 14000, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const r = 2000 * Math.pow(50, Math.pow(rand(), .75)), z = rand() * 2 - 1, a = rand() * 6.283, q = Math.sqrt(1 - z * z); p.set([r * q * Math.cos(a), r * z, r * q * Math.sin(a)], i * 3); }
    this.oort = new THREE.Points(buf({ position: [p, 3] }), mat({ depthTest: false, blending: ADD, uniforms: { off: { value: new THREE.Vector3() }, dpr: { value: 1 }, k: { value: 0 } },
      vertexShader: 'uniform vec3 off;uniform float dpr;void main(){gl_PointSize=1.6*dpr;gl_Position=projectionMatrix*viewMatrix*vec4(position+off,1.);}',
      fragmentShader: `uniform float k;void main(){${DOT}gl_FragColor=vec4(vec3(.62,.78,.9)*k,1.);}` }));
    this.oort.frustumCulled = false; this.mid.add(this.oort);
    this.radio = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 48), mat({ depthTest: false, blending: ADD, side: THREE.DoubleSide, uniforms: { k: { value: 0 } },
      vertexShader: 'varying vec3 n,v;void main(){vec4 p=modelMatrix*vec4(position,1.);n=normalize(mat3(modelMatrix)*normal);v=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
      fragmentShader: 'uniform float k;varying vec3 n,v;void main(){float f=1.-abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(vec3(.4,.72,1.)*(.03+.75*pow(f,4.))*k,1.);}' }));
    this.radio.frustumCulled = false; this.mid.add(this.radio);
  }
  // --- Planeten, Monde, Sterne ---
  makeBodies() {
    const sphere = new THREE.SphereGeometry(1, 128, 72), quad = new THREE.PlaneGeometry(2, 2); this.bodies = []; this.white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this.white.needsUpdate = true;
    for (const o of this.cat.list) {
      if (!(o.body || o.star || o.hole)) continue;
      const hot = o.star || o.id === 'sun', col = o.star ? starColor(o.ci) : o.id === 'sun' ? [1, .93, .8] : o.col || [1, 1, 1];
      const m = new THREE.Mesh(sphere, new THREE.ShaderMaterial({
        uniforms: { map: { value: this.white }, night: { value: this.white }, clouds: { value: this.white }, sun: { value: new THREE.Vector3() }, tint: { value: new THREE.Vector3(...col) }, atm: { value: new THREE.Vector3(...(o.atm || [0, 0, 0])) }, spin: { value: 0 } },
        defines: { ...(hot && { HOT: 1 }), ...(o.id === 'earth' && { EARTH: 1 }), ...(o.hole && { HOLE: 1 }) },
        vertexShader: HEAD + `varying vec2 u;varying vec3 n,v;void main(){u=uv;vec4 p=modelMatrix*vec4(position,1.);n=mat3(modelMatrix)*normal;v=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;
        #include <logdepthbuf_vertex>
        }`,
        fragmentShader: FHEAD + `uniform sampler2D map,night,clouds;uniform vec3 sun,tint,atm;uniform float spin;varying vec2 u;varying vec3 n,v;
        void main(){
        #include <logdepthbuf_fragment>
        vec3 N=normalize(n),V=-normalize(v);float nv=max(dot(N,V),0.);
        #ifdef HOLE
          gl_FragColor=vec4(0.,0.,0.,1.);
        #elif defined(HOT)
          vec3 t=texture2D(map,u).rgb;float g=dot(t,vec3(.4,.4,.2));gl_FragColor=vec4(tint*(.55+.75*g)*(.45+.65*pow(nv,.55)),1.);
        #else
          float l=dot(N,sun);vec3 day=texture2D(map,u).rgb*tint;float lit=smoothstep(-.04,.25,l)*(.25+.85*max(l,0.));
          vec3 c;
          #ifdef EARTH
            float cl=texture2D(clouds,vec2(u.x-spin,u.y)).r;vec3 nt=texture2D(night,u).rgb;
            float sea=smoothstep(.02,.16,day.b-day.r);vec3 h=normalize(sun+V);day=mix(vec3(dot(day,vec3(.3,.5,.2))),pow(day,vec3(.9)),.82)*1.08+sea*pow(max(dot(N,h),0.),70.)*.45;
            c=mix(day,vec3(1.),cl*.9)*lit*1.12+nt*nt*vec3(1.5,1.2,.8)*smoothstep(.08,-.14,l)*(1.-.75*cl);
          #else
            c=day*(lit*1.1+.006);
          #endif
          c+=atm*pow(1.-nv,3.6)*smoothstep(-.2,.45,l)*.7;gl_FragColor=vec4(c,1.);
        #endif
        }` }));
      m.matrixAutoUpdate = false; m.frustumCulled = false; m.visible = false; this.near.add(m); const b = { o, m, col };
      if (o.atm) { b.halo = new THREE.Mesh(sphere, mat({ side: THREE.BackSide, blending: ADD, uniforms: { hk: { value: 1 }, sun: m.material.uniforms.sun, atm: m.material.uniforms.atm },
        vertexShader: HEAD + `varying vec3 n,v;void main(){vec4 p=modelMatrix*vec4(position,1.);n=mat3(modelMatrix)*normal;v=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;
        #include <logdepthbuf_vertex>
        }`,
        fragmentShader: FHEAD + `uniform vec3 sun,atm;uniform float hk;varying vec3 n,v;void main(){
        #include <logdepthbuf_fragment>
        vec3 N=normalize(n);float f=max(dot(N,normalize(v)),0.);gl_FragColor=vec4(atm*pow(f*3.4,3.)*smoothstep(-.25,.4,dot(N,sun))*.9*hk,1.);}` }));
        b.halo.matrixAutoUpdate = false; b.halo.frustumCulled = false; b.halo.visible = false; this.near.add(b.halo); }
      if (hot || o.hole) { b.glow = new THREE.Mesh(quad, mat({ blending: ADD, uniforms: { tint: { value: new THREE.Vector3(...(o.hole ? [1, .6, .3] : col)) }, disc: { value: .1 }, k: { value: 1 } },
        vertexShader: HEAD + `varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);
        #include <logdepthbuf_vertex>
        }`,
        fragmentShader: FHEAD + `uniform vec3 tint;uniform float disc,k;varying vec2 u;void main(){
        #include <logdepthbuf_fragment>
        float r=length(u);if(r>1.)discard;float x=max(r-disc*.9,0.)/(1.-disc*.9);float g=pow(1.-x,5.)*.75+exp(-x*26.)*.7;gl_FragColor=vec4(mix(tint,vec3(1.),exp(-x*30.))*g*(1.-r)*k*1.25,1.);}` }));
        b.glow.matrixAutoUpdate = false; b.glow.frustumCulled = false; b.glow.renderOrder = 2; this.near.add(b.glow); }
      if (o.ring) this.makeRing(b);
      this.bodies.push(b); o.vis = b;
    }
  }
  makeRing(b) {
    const g = new THREE.RingGeometry(o1(b.o.ring[0]), o1(b.o.ring[1]), 256, 1); function o1(x) { return x * 1e3 / b.o.r; }
    g.rotateX(-Math.PI / 2);
    b.ring = new THREE.Mesh(g, mat({ side: THREE.DoubleSide, uniforms: { map: { value: this.white }, sun: b.m.material.uniforms.sun, a: { value: new THREE.Vector2(o1(b.o.ring[0]), o1(b.o.ring[1])) }, c: { value: new THREE.Vector3() }, R: { value: 1 } },
      vertexShader: HEAD + `varying vec3 w;varying float r;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;r=length(position);gl_Position=projectionMatrix*viewMatrix*p;
      #include <logdepthbuf_vertex>
      }`,
      fragmentShader: FHEAD + `uniform sampler2D map;uniform vec3 sun,c;uniform vec2 a;uniform float R;varying vec3 w;varying float r;void main(){
      #include <logdepthbuf_fragment>
      vec4 t=texture2D(map,vec2((r-a.x)/(a.y-a.x),.5));vec3 p=(w-c)/R;float s=dot(p,sun);float d=length(p-s*sun);float sh=s<0.?smoothstep(.94,1.,d):1.;gl_FragColor=vec4(t.rgb*(.06+.94*sh),t.a);}` }));
    b.ring.matrixAutoUpdate = false; b.ring.frustumCulled = false; b.ring.renderOrder = 1; this.near.add(b.ring);
  }
  setTextures() {
    const T = this.tex;
    for (const { o, m, ring } of this.bodies) {
      const u = m.material.uniforms; u.map.value = (o.tex && T[o.tex]) || (o.star && T.sun) || (o.body && !o.tex && o.id !== 'titan' && T.moon) || this.white;
      if (o.id === 'earth') { u.night.value = T.earth_night || this.white; u.clouds.value = T.earth_clouds || this.white; }
      if (ring && T.saturn_ring) ring.material.uniforms.map.value = T.saturn_ring;
    }
    if (T.sky) this.sky.material.uniforms.map.value = T.sky;
    if (T.cmb) for (const e of this.edge) e.material.uniforms.map.value = T.cmb;
  }
  // --- Umlaufbahnen: jedes Bild neu um den Planeten herum berechnet, damit die Linie exakt durch ihn läuft ---
  makeOrbits() {
    this.orb = this.cat.list.filter(o => o.solar && !o.probe && o.id !== 'sun'); const N = this.oN = 110, n = this.orb.length * N * 4;
    this.op = new Float32Array(n * 3); this.oc = new Float32Array(n * 3);
    const g = buf({ position: [this.op, 3], color: [this.oc, 3] }); g.attributes.position.usage = g.attributes.color.usage = THREE.DynamicDrawUsage;
    this.lines = new THREE.LineSegments(g, mat({ blending: ADD, vertexShader: HEAD + `attribute vec3 color;varying vec3 c;void main(){c=color;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      #include <logdepthbuf_vertex>
      }`, fragmentShader: FHEAD + `varying vec3 c;void main(){
      #include <logdepthbuf_fragment>
      gl_FragColor=vec4(c,1.);}` })); this.lines.frustumCulled = false; this.near.add(this.lines);
  }
  drawOrbits(cam, target) {
    const N = this.oN, low = smooth(1.06, 1.6, len(sub(cam, this.cat.by.earth.pos)) / this.cat.by.earth.r); let k = 0, close = low; for (const o of this.orb) if (o.kind === 'Planet') close = Math.min(close, .22 + .78 * smooth(o.r * 25, o.r * 700, len(sub(cam, o.pos)))); const { op, oc, cat } = this;
    if (this.showOrbits !== false) for (const o of this.orb) {
      if (!o.el) continue;
      const par = o.parent === 'sun' ? [0, 0, 0] : cat.by[o.parent].pos, d = len(sub(cam, par)), px = o.el.a / d * this.ppr;
      let a = smooth(12, 40, px) * (o.parent === 'sun' ? close : low * smooth(2500, 400, d / o.el.a));
      a *= .25 + .75 * smooth(25, 900, len(sub(cam, o.pos)) / o.r);
      if (o.kind !== 'Planet' && o.parent === 'sun') a *= .35; if (o === target) a = Math.max(a, .35) * 1.4;
      if (a < .01) continue;
      const c = o.id === 'earth' || o.id === 'moon' ? [.45, .75, 1] : [.62, .6, .57], base = sub(par, cam); let pr, pa;
      for (let j = -N; j <= N; j++) {
        const u = j / N, E = o.E + Math.sign(u) * Math.abs(u) ** 3 * Math.PI, q = onOrbit(o.el, E), p = [(q[0] + base[0]) / U, (q[1] + base[1]) / U, (q[2] + base[2]) / U], al = a * (u <= 0 ? .85 - .6 * -u : .25);
        if (pr) { op.set(pr, k * 3); op.set(p, k * 3 + 3); for (let i = 0; i < 3; i++) { oc[k * 3 + i] = c[i] * pa; oc[k * 3 + 3 + i] = c[i] * al; } k += 2; }
        pr = p; pa = al;
      }
    }
    const g = this.lines.geometry; g.setDrawRange(0, k); this.lines.visible = k > 0;
    for (const n of ['position', 'color']) { g.attributes[n].clearUpdateRanges(); g.attributes[n].addUpdateRange(0, k * 3); g.attributes[n].needsUpdate = true; }
  }
  // --- Leuchtpunkte für alles, was zu klein für eine Scheibe ist ---
  makeBeacons() {
    this.bl = this.cat.list.filter(o => o.solar && o.id !== 'sun'); const n = this.bl.length;
    this.bp = new Float32Array(n * 3); this.bc = new Float32Array(n * 4);
    this.beacons = new THREE.Points(buf({ position: [this.bp, 3], color: [this.bc, 4] }), mat({ blending: ADD, uniforms: { dpr: { value: 1 } },
      vertexShader: HEAD + `attribute vec4 color;uniform float dpr;varying vec3 c;void main(){c=color.rgb;gl_PointSize=color.a*dpr;gl_Position=color.a<=0.?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(position,1.);
      #include <logdepthbuf_vertex>
      }`, fragmentShader: FHEAD + `varying vec3 c;void main(){${DOT}
      #include <logdepthbuf_fragment>
      gl_FragColor=vec4(c*(1.-r*r),1.);}` })); this.beacons.frustumCulled = false; this.near.add(this.beacons);
  }

  // --- Nachrichtenwellen: Ringscheibe für den Tag, Kugelschalen für einzelne Sendungen ---
  makeNews() {
    this.disks = Array.from({ length: 5 }, () => { const t = new THREE.DataTexture(new Uint8Array(96 * 4), 96, 1); t.needsUpdate = true;
    const disk = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), mat({ side: THREE.DoubleSide, blending: ADD, depthTest: true, uniforms: { map: { value: t }, a0: { value: 1 }, a1: { value: 0 }, k: { value: 0 } },
      vertexShader: HEAD + `varying vec2 p;void main(){p=position.xz;gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);
      #include <logdepthbuf_vertex>
      }`,
      fragmentShader: FHEAD + `uniform sampler2D map;uniform float a0,a1,k;varying vec2 p;void main(){
      #include <logdepthbuf_fragment>
      float age=length(p)*a0;if(age>a0||age<a1)discard;float u=(a0-age)/86400.;vec4 c=texture2D(map,vec2(u,.5));float f=fract(u*96.);
      float w=fwidth(u*96.);float line=mix(smoothstep(0.,.12,f)*smoothstep(1.,.88,f),.8,clamp(w*2.,0.,1.));gl_FragColor=vec4(c.rgb*(.25+.75*c.a)*(.35+.65*line)*k,1.);}` }));
    disk.matrixAutoUpdate = false; disk.frustumCulled = false; disk.visible = false; disk.renderOrder = -3; this.near.add(disk); return disk; });
    const g = new THREE.SphereGeometry(1, 96, 48);
    this.waves = Array.from({ length: 9 }, () => { const m = new THREE.Mesh(g, mat({ side: THREE.BackSide, blending: ADD, depthTest: false, uniforms: { k: { value: 0 }, tint: { value: new THREE.Vector3() } },
      vertexShader: 'varying vec3 n,v;void main(){vec4 p=modelMatrix*vec4(position,1.);n=mat3(modelMatrix)*normal;v=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
      fragmentShader: 'uniform float k;uniform vec3 tint;varying vec3 n,v;void main(){float f=1.-abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(tint*(.02+pow(f,7.))*k,1.);}' }));
      m.matrixAutoUpdate = false; m.frustumCulled = false; m.visible = false; m.renderOrder = -2; this.near.add(m); return m; });
  }
  setDay(i, count, colors) { const m = Math.max(...count, 1), tex = this.disks[i].material.uniforms.map.value, a = tex.image.data; count.forEach((c, i) => a.set([...colors[i].map(v => v * 255), c / m * 255], i * 4)); tex.needsUpdate = true; }
  drawNews(cam) {
    const N = this.news, e = sub(this.cat.by.earth.pos, cam), at = (m, R) => m.matrix.makeScale(R / U, R / U, R / U).setPosition(e[0] / U, e[1] / U, e[2] / U), d = len(e);
    this.disks.forEach((disk, i) => { const D = N?.days?.[i]; disk.visible = !!D; if (!D) return; const R = D.a0 * 299792458, u = disk.material.uniforms; u.a0.value = D.a0; u.a1.value = D.a1; u.k.value = (D.on ? .5 : .3) * smooth(.1 * AU, 4 * AU, d) * (1 - smooth(40 * R, 400 * R, d)); at(disk, R); });
    this.waves.forEach((m, i) => { const w = N?.waves[i]; m.visible = !!w && w.R > 0; if (!m.visible) return; at(m, w.R); m.material.uniforms.tint.value.set(...w.color); m.material.uniforms.k.value = (w.on ? 1.1 : .3) * (1 - smooth(60 * w.R, 600 * w.R, d)); m.material.side = d < w.R ? THREE.BackSide : THREE.FrontSide; });
  }

  render(cam, q, jd, target) {
    const { ppr, cat } = this, dSun = len(cam), dGC = len(sub(cam, GC)), toGC = Math.min(dSun, dGC), px = ppr * this.dpr, V3 = (v, a, s) => v.set(a[0] / s, a[1] / s, a[2] / s);
    this.cam.quaternion.copy(q); this.cam.updateMatrixWorld(); const neg = mul(cam, -1);
    // Belichtung: helle nahe Scheiben überstrahlen schwache Hintergründe
    let glare = 0; for (const o of [cat.by.sun, ...this.orb]) { const d = len(sub(cam, o.pos)), a = o.r / d; if (a > .02) glare = Math.max(glare, smooth(.02, .5, a)); }
    const sky = this.micro.update(cam), dim = (1 - .6 * glare) * (1 - sky), inside = 1 - smooth(250 * PC, 3500 * PC, dSun);
    if (this.sky.material.uniforms.map.value) { this.sky.visible = inside > .001; this.sky.material.uniforms.k.value = inside * .8 * dim; }
    if (this.stars) { const u = this.stars.material.uniforms; V3(u.off.value, neg, PC); u.dpr.value = this.dpr; u.k.value = dim; this.stars.visible = dSun < 60 * KPC && sky < .99; }
    if (this.mw) {
      const k = 1 - inside, off = sub(GC, cam), a = this.mw.material.uniforms, b = this.disc.material.uniforms, seen = k > .001 && dGC < 60 * MPC;
      this.mw.visible = this.disc.visible = seen; V3(a.off.value, off, PC); V3(b.off.value, off, PC); a.px.value = px; const e = smooth(0, 40 * KPC, dGC); a.k.value = k * (.5 + .25 * e); b.k.value = k * 1.05;
    }
    const out = smooth(25 * KPC, 350 * KPC, dGC);
    for (const m of this.models) { const o = m.userData, off = sub(o.pos, cam), d = len(off), u = m.material.uniforms, size = o.r / d * ppr; m.visible = size > .6 && (out > .001 || inside > .5 || size > 4); V3(u.off.value, off, MPC); u.s.value = o.r / MPC; u.px.value = px; u.k.value = smooth(.6, 4, size) * (inside > .5 ? (o.id === 'm31' ? .25 : 0) : 1); if (!u.k.value) m.visible = false; }
    if (this.m31) this.m31.visible = this.m31.userData.visible;
    if (this.gals) { const u = this.gals.material.uniforms; V3(u.off.value, neg, MPC); u.dpr.value = this.dpr; u.ppr.value = ppr; u.k.value = out * (1 - .95 * smooth(150 * MPC, 3000 * MPC, dSun)); u.lim.value = 17 + 2 * smooth(3 * MPC, 40 * MPC, dSun) + 5 * Math.log10(Math.max(1, dSun / (30 * MPC))); this.gals.visible = out > .001; }
    if (this.deep) { const u = this.deep.material.uniforms, k = smooth(40 * MPC, 500 * MPC, dSun); V3(u.off.value, neg, MPC); u.dpr.value = this.dpr; u.k.value = k * (1. - .72 * smooth(3000 * MPC, 30000 * MPC, dSun)); u.view.value = Math.max(dSun / MPC, 500); this.deep.visible = k > .001; }
    const ek = smooth(2500 * MPC, 14000 * MPC, dSun), isIn = dSun < EDGE; this.edge.forEach((e, i) => { const u = e.material.uniforms; e.visible = ek > .001 && !!u.map.value && !(i === 1 && isIn); u.k.value = ek * (i ? 1 : .8); u.inside.value = isIn ? 1 : 0; e.matrix.makeBasis(new THREE.Vector3(...GX), new THREE.Vector3(...GZ), new THREE.Vector3(...mul(GY, -1))).setPosition(...mul(neg, 1 / MPC)); });
    { const u = this.oort.material.uniforms, k = smooth(1500 * AU, 20000 * AU, dSun) * (1 - smooth(4 * LY, 25 * LY, dSun)); u.k.value = k * .36; u.dpr.value = this.dpr; V3(u.off.value, neg, AU); this.oort.visible = k > .001; }
    { const k = smooth(25 * LY, 160 * LY, dSun) * (1 - smooth(8000 * LY, 40000 * LY, dSun)), R = cat.by.radio.r / PC; this.radio.visible = k > .001 && !this.news?.waves.length; this.radio.material.uniforms.k.value = k; this.radio.matrixAutoUpdate = false; this.radio.matrix.makeScale(R, R, R).setPosition(...mul(neg, 1 / PC)); }
    // Asteroiden
    const nearSolar = dSun < 5000 * AU;
    if (this.ast) { let k = 1 - smooth(300 * AU, 2500 * AU, dSun); for (const o of this.orb) if (o.kind === 'Planet') k *= smooth(o.r * 60, .25 * AU, len(sub(cam, o.pos))); const u = this.ast.material.uniforms; k *= 1 - .84 * smooth(6 * AU, 90 * AU, dSun); this.ast.visible = k > .01; u.k.value = k; u.dpr.value = this.dpr; u.t.value = jd - EPOCH; V3(u.off.value, neg, AU); }
    // Körper
    const M = new THREE.Matrix4(), x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(), cr = new THREE.Vector3(1, 0, 0).applyQuaternion(q), cu = new THREE.Vector3(0, 1, 0).applyQuaternion(q), cb = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    for (const b of this.bodies) {
      const { o, m } = b, rel = sub(o.pos, cam), d = len(rel), disc = o.r / d * ppr;
      m.visible = disc > .25;
      if (m.visible) {
        const [ax, ay, az] = bodyAxes(o, jd), R = o.r / U; m.matrix.makeBasis(x.set(...ax).multiplyScalar(R), y.set(...ay).multiplyScalar(R * (o.flat || 1)), z.set(...az).multiplyScalar(R)).setPosition(rel[0] / U, rel[1] / U, rel[2] / U);
        const s = norm(mul(o.pos, -1)); m.material.uniforms.sun.value.set(...s); m.material.uniforms.spin.value = cloudDrift(jd);
        if (b.halo) b.halo.matrix.copy(m.matrix).scale(x.set(1.04, 1.04, 1.04));
        if (b.ring) { b.ring.matrix.copy(m.matrix).scale(x.set(1, 1 / o.flat, 1)); b.ring.material.uniforms.c.value.set(rel[0] / U, rel[1] / U, rel[2] / U); b.ring.material.uniforms.R.value = R; }
      }
      if (b.halo) { b.halo.visible = m.visible && disc > 6 && d > o.r * 1.045; b.halo.material.uniforms.hk.value = smooth(1.045, 1.35, d / o.r); } if (b.ring) b.ring.visible = m.visible;
      if (b.glow) {
        const mag = (o.id === 'sun' ? 4.83 : o.M ?? 0) + 5 * Math.log10(Math.max(d / PC, 1e-12)) - 5, dot = o.hole ? 0 : clamp(Math.max(1.6 + (5 - mag) * .85, o.star && d < 12 * LY ? 9 : 0), 0, 46), size = Math.max(dot, disc * (o.hole ? 3 : 5)), S = size / ppr * d / U;
        b.glow.visible = size > 2 && d < 5e4 * LY; b.glow.material.uniforms.disc.value = Math.min(disc / size, .5); b.glow.material.uniforms.k.value = 1;
        b.glow.matrix.makeBasis(x.copy(cr).multiplyScalar(S), y.copy(cu).multiplyScalar(S), z.copy(cb).multiplyScalar(S)).setPosition(rel[0] / U, rel[1] / U, rel[2] / U);
      }
    }
    // Leuchtpunkte
    this.bl.forEach((o, i) => {
      const rel = sub(o.pos, cam), d = len(rel), disc = o.r / d * ppr, planet = o.kind === 'Planet', par = o.parent && o.parent !== 'sun' ? cat.by[o.parent] : null;
      let a = (1 - smooth(1.2, 3, disc)) * (1 - smooth(3000 * AU, 20000 * AU, dSun)) * (1 - sky) * (o.probe ? smooth(5e4, 5e5, d) : 1); if (par) a *= smooth(3, 14, (o.el ? o.el.a : 1.5e9) / d * ppr);
      const c = o.id === 'earth' ? [.55, .8, 1] : o.col || (o.tex && { mars: [1, .6, .4], neptune: [.5, .65, 1], uranus: [.7, .95, 1], saturn: [1, .9, .7], jupiter: [1, .88, .75] }[o.tex]) || [1, 1, 1];
      this.bp.set([rel[0] / U, rel[1] / U, rel[2] / U], i * 3); this.bc.set([c[0] * a, c[1] * a, c[2] * a, a > .01 ? (planet ? 4 : o.probe ? 3 : 2.6) : 0], i * 4);
    });
    this.beacons.visible = nearSolar || dSun < 20000 * AU; this.beacons.geometry.attributes.position.needsUpdate = this.beacons.geometry.attributes.color.needsUpdate = true; this.beacons.material.uniforms.dpr.value = this.dpr;
    this.drawNews(cam);
    if (nearSolar) this.drawOrbits(cam, target); else this.lines.visible = false;
    const r = this.r; r.setClearColor(new THREE.Color().setRGB(SKY[0] * sky, SKY[1] * sky, SKY[2] * sky, THREE.LinearSRGBColorSpace), 1); r.clear(); r.render(this.far, this.cam); r.clearDepth(); r.render(this.mid, this.cam); r.clearDepth(); r.render(this.near, this.cam); if (this.micro.active) { r.clearDepth(); r.render(this.micro.scene, this.cam); }
  }
  // Bildschirmposition eines Weltpunkts: [x, y, Entfernung] oder null, wenn hinter der Kamera
  project(p, cam) {
    const rel = sub(p, cam), d = len(rel); if (d === 0) return null;
    const v = new THREE.Vector3(rel[0] / d, rel[1] / d, rel[2] / d).applyQuaternion(this._qi ??= new THREE.Quaternion()); if (v.z > -.05) return null;
    return [this.w * (.5 + (this.sx || 0)) - v.x / v.z * this.ppr, this.h * (.5 - (this.sy || 0)) + v.y / v.z * this.ppr, d];
  }
  beginProject() { (this._qi ??= new THREE.Quaternion()).copy(this.cam.quaternion).invert(); }
}
