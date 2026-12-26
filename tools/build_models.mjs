// NASA-Modelle (GLB) in ein kompaktes Format umwandeln: Punkte als Int16, Farbe je Punkt, Dreiecke.  node build_models.mjs <glb-ordner> <ziel.json>
// Braucht: @gltf-transform/core, extensions, functions, draco3dgltf, meshoptimizer
import { NodeIO, getBounds } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { flatten, weld, simplify } from '@gltf-transform/functions';
import draco from 'draco3dgltf'; import { MeshoptSimplifier } from 'meshoptimizer'; import fs from 'node:fs';
const [, , src, out] = process.argv, io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco.createDecoderModule() });
const pick = { voyager: ['vA.glb', 1], pioneer: ['pioneer.glb', 1], jwst: ['jB.glb', .25] }, res = {};
const COL = { Pioneer_silver_01: [.62, .62, .64], dish_AO: [.86, .86, .84], norm_trans: [.8, .8, .8], Tex_black: [.1, .1, .1], Pioneer_silver_02: [.6, .6, .62], other_AO: [.7, .7, .7], Pioneer_tex_01: [.55, .5, .45], pioneer_tex_02: [.5, .47, .42], foil_gold: [.85, .6, .2], foil_silver: [.75, .75, .78] };
for (const [id, [file, ratio]] of Object.entries(pick)) {
  const doc = await io.read(`${src}/${file}`); for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) for (const s of p.listSemantics()) if (s !== 'POSITION') p.setAttribute(s, null);
  await doc.transform(flatten(), weld()); if (ratio < 1) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error: .004 }));
  const b = getBounds(doc.getRoot().listScenes()[0]), c = [0, 1, 2].map(i => (b.min[i] + b.max[i]) / 2), h = Math.max(...[0, 1, 2].map(i => b.max[i] - b.min[i])) / 2, P = [], K = [], I = [], parts = [];
  for (const n of doc.getRoot().listNodes()) { const m = n.getMesh(); if (!m) continue; const M = n.getWorldMatrix();
    for (const p of m.listPrimitives()) { const a = p.getAttribute('POSITION'), base = P.length / 3, mt = p.getMaterial(), f = COL[mt?.getName()] || mt?.getBaseColorFactor() || [.7, .7, .7], v = []; const lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9];
      if (mt && mt.getAlpha() < .1) continue;
      for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); const w = [0, 1, 2].map(r => (M[r] * v[0] + M[4 + r] * v[1] + M[8 + r] * v[2] + M[12 + r] - c[r]) / h); w.forEach((x, k) => { lo[k] = Math.min(lo[k], x); hi[k] = Math.max(hi[k], x); }); P.push(...w.map(x => Math.round(x * 32767))); K.push(...f.slice(0, 3).map(x => Math.round(Math.min(1, x) * 255))); }
      const ix = p.getIndices(); for (let i = 0; i < ix.getCount(); i++) I.push(base + ix.getScalar(i)); parts.push([mt?.getName(), ix.getCount() / 3, lo.map(x => +x.toFixed(2)), hi.map(x => +x.toFixed(2))]); } }
  const big = P.length / 3 > 65535, b64 = t => Buffer.from(t.buffer).toString('base64'); res[id] = { half: h, big, p: b64(new Int16Array(P)), c: b64(new Uint8Array(K)), i: b64(big ? new Uint32Array(I) : new Uint16Array(I)) };
  console.log(id, 'Punkte', P.length / 3, 'Dreiecke', I.length / 3, 'halbe Länge', h.toFixed(2), 'Maße', [0, 1, 2].map(i => (b.max[i] - b.min[i]).toFixed(2)).join(' × ')); parts.sort((a, b) => b[1] - a[1]).slice(0, 14).forEach(p => console.log('  ', JSON.stringify(p)));
}
fs.writeFileSync(out, JSON.stringify(res)); console.log((fs.statSync(out).size / 1e6).toFixed(2), 'MB');
