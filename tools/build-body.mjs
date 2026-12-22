// Builds models/body.bin (3D muscle figure) from the Z-Anatomy FBX files.
//
//   npm i three@0.188.0 three-mesh-bvh meshoptimizer      (in any scratch folder)
//   node build-body.mjs <folder with the FBX files> <output file>
//
// Source: https://github.com/LluisV/Z-Anatomy, Resources/Models/FBX:
//   MuscularSystem100.fbx, SkeletalSystem100.fbx, "Regions of human body100.fbx"
// Head: BodyParts3D 4.0 skin (CC BY 4.0) as packed by https://github.com/ashemag/human-atlas,
//   public/models: atlas.json and body-*.bin.gz
// The model and this output are CC BY-SA 4.0, see models/LICENSE.md.
//
// Only the left half is stored; the app mirrors it. Layout of the file:
//   uint32 headerBytes, JSON header (padded to 4), vertices (12 bytes each), uint16 indices
//   vertex: uint16 x,y,z · uint8 group · uint8 tendon · int8 nx,ny,nz · uint8 light

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import * as T from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBVH } from 'three-mesh-bvh';
import { MeshoptSimplifier } from 'meshoptimizer';

const [dir, outFile] = process.argv.slice(2);
globalThis.window = globalThis;
globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {} }) };
await MeshoptSimplifier.ready;

// ---------- which mesh belongs to which muscle group of the app ----------
const GROUPS = ['Haut', 'Knochen', 'Weitere', 'Brust', 'Rücken', 'Schultern', 'Bizeps', 'Trizeps', 'Unterarme', 'Quadrizeps', 'Beinbeuger', 'Gesäß', 'Waden', 'Bauch'];
const MUSCLE_RULES = [
  ['Brust', /pectoralis_major/i],
  ['Rücken', /^(Latissimus|(Ascending|Transverse|Descending)_part_of_trapezius|Teres_m|Infraspinatus|Rhomboid|Iliocostalis_(lumb|thor)|Longissimus_thor|Spinalis_thor)/],
  ['Schultern', /deltoid_muscle/],
  ['Bizeps', /biceps_brachii|^Brachialis|^Coracobrachialis_m/],
  ['Trizeps', /triceps_brachii|^Anconeus/],
  ['Unterarme', /^(Brachioradialis|Palmaris_longus|Flexor_(carpi|pollicis_longus|digitorum_profundus)|Extensor_(carpi|digitorum(?!_(longus|brevis))|digiti_minimi|pollicis|indicis)|Abductor_pollicis_longus|Supinator|Pronator)|pronator_teres|flexor_(carpi|digitorum_superf)|extensor_carpi/],
  ['Quadrizeps', /^(Rectus_femoris|Vastus)/],
  ['Beinbeuger', /biceps_femoris|^Semi(tendinosus|membranosus)/],
  ['Gesäß', /^Gluteus/],
  ['Waden', /gastrocnemius|^Soleus/],
  ['Bauch', /^(Rectus_abdominis|External_abdominal|Internal_abdominal|Pyramidalis)/],
  ['Weitere', /^(Sartorius|Gracilis|Adductor_(longus|magnus|brevis)|Pectineus|Tensor_fasciae|Iliotibial|Tibialis_anterior|Fibularis_(longus|brevis|tertius)|Extensor_(digitorum|hallucis)_longus|Flexor_digitorum_longus|Calcaneal_tendon|Serratus_anterior|Sternocleido|Scalenus|Splenius|Levator_scap|Semispinalis_cap|Sternohyoid|Sternothyroid|Omohyoid|Iliacus|Psoas|Popliteus|Plantaris_m|Subscapularis|Supraspinatus|Inguinal|Linea_alba|Internal_intercostal)/],
];
const NOT_MUSCLE = /bursa|sheath|fascia[lr]?$|_fascia_|septum|retinaculum/i;
const SKIN = /^(Muscular_tri|Carotid_tri)|_of_hand|^Palm|_of_foot|Heel|Metatarsal_reg|Hallucial|^Sole|malleol|region_of_ankle|region_of_wrist|Radial_fov/i;
const SKIN_NOT = /Hair|Eyelash|Nail|Perionyx|forearm|gluteal/i;
const BONE = /^(Femurl|Tibial|Fibulal|Patellal|Patellar_ligamentl|Hip_bonel|Sacrum|Coccyx|Vertebra_.*|Atlas.*|Axis.*|.*[Rr]ibl?|.*[Cc]ostal_cartilage.*l|Body_of_sternum|Manubrium.*|Xiphoid_process|Claviclel|Scapulal|Humerusl|Radiusl|Ulnal|Olecranonl)$/;

// ---------- load, keep the left half, weld ----------
function load(file, pick) {
  const b = fs.readFileSync(path.join(dir, file));
  const root = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '');
  root.updateMatrixWorld(true);
  const parts = [];
  const names = new Set(); root.traverse((m) => names.add(m.name));
  root.traverse((m) => {
    if (!m.isMesh || (/r$/.test(m.name) && names.has(m.name.replace(/r$/, 'l')))) return;   // right side
    const n = m.geometry.attributes.position.count / 3;
    if (n <= 12) return;
    const group = pick(m.name);
    if (!group) return;
    const mats = [].concat(m.material).map((x) => x.name);
    const flag = new Float32Array(n * 3);
    (m.geometry.groups.length ? m.geometry.groups : [{ start: 0, count: n * 3, materialIndex: 0 }])
      .forEach((g) => { if (/^(Tendon|Ligament)/.test(mats[g.materialIndex])) flag.fill(1, g.start, g.start + g.count); });
    const pos = m.geometry.attributes.position.clone().applyMatrix4(m.matrixWorld);
    if (m.matrixWorld.determinant() < 0) flip(pos.array, flag);   // mirrored object: turn the faces outward again
    parts.push(weld(m.name, group, pos, flag));
  });
  return parts;
}

function flip(pos, flag) {
  for (let i = 0; i < flag.length; i += 3) {
    for (let a = 0; a < 3; a++) [pos[(i + 1) * 3 + a], pos[(i + 2) * 3 + a]] = [pos[(i + 2) * 3 + a], pos[(i + 1) * 3 + a]];
    [flag[i + 1], flag[i + 2]] = [flag[i + 2], flag[i + 1]];
  }
}

function weld(name, group, pos, flag) {
  let g = new T.BufferGeometry().setAttribute('position', pos);
  g = mergeVertices(g, 1e-3);
  const idx = g.index.array, p = g.attributes.position.array, count = p.length / 3;
  const sum = new Float32Array(count), hits = new Float32Array(count);
  idx.forEach((v, i) => { sum[v] += flag[i]; hits[v]++; });
  g.computeVertexNormals();
  return { name, group, pos: Float32Array.from(p), nor: g.attributes.normal.array, ten: sum.map((s, i) => s / (hits[i] || 1)), idx: Uint32Array.from(idx) };
}

function smooth(part, rounds) {   // Laplacian: calms facial features and region borders
  const n = part.pos.length / 3, near = Array.from({ length: n }, () => new Set());
  for (let i = 0; i < part.idx.length; i += 3) for (let a = 0; a < 3; a++) {
    near[part.idx[i + a]].add(part.idx[i + (a + 1) % 3]); near[part.idx[i + (a + 1) % 3]].add(part.idx[i + a]);
  }
  const mid = Array.from({ length: n }, (_, v) => Math.abs(part.pos[v * 3]) < 0.15);   // stays on the mirror plane
  for (let r = 0; r < rounds; r++) {
    const old = part.pos.slice();
    near.forEach((s, v) => { if (!s.size) return; for (let a = 0; a < 3; a++) { let m = 0; s.forEach((o) => { m += old[o * 3 + a]; }); part.pos[v * 3 + a] = old[v * 3 + a] * 0.5 + (m / s.size) * 0.5; } if (mid[v]) part.pos[v * 3] = -0.02; });
  }
  const g = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(part.pos, 3)).setIndex(new T.BufferAttribute(part.idx, 1));
  g.computeVertexNormals(); part.nor = g.attributes.normal.array;
  mid.forEach((m, v) => { if (m) part.nor[v * 3] = 0; });
}

// Closes openings that lie entirely on one side of the face (the eye).
function closePatches(part) {
  const pos = [...part.pos], ten = [...part.ten], idx = [...part.idx], next = new Map(), edges = new Set();
  for (let i = 0; i < idx.length; i += 3) for (let a = 0; a < 3; a++) edges.add(`${idx[i + a]},${idx[i + (a + 1) % 3]}`);
  edges.forEach((e) => { const [a, b] = e.split(','); if (!edges.has(`${b},${a}`)) next.set(+b, +a); });
  const seen = new Set();
  for (const s of next.keys()) {
    const loop = []; let v = s;
    while (v !== undefined && !seen.has(v)) { seen.add(v); loop.push(v); v = next.get(v); }
    if (v !== s || loop.length < 3 || loop.some((x) => pos[x * 3] < 0.2)) continue;
    const c = [0, 1, 2].map((a) => loop.reduce((sum, x) => sum + pos[x * 3 + a], 0) / loop.length);
    if (c[1] < 155) continue;                              // that is the edge of the neck
    c[2] += 0.5;                                           // slightly rounded lid
    loop.forEach((x, i) => idx.push(x, loop[(i + 1) % loop.length], pos.length / 3));
    pos.push(...c); ten.push(0);
  }
  Object.assign(part, { pos: Float32Array.from(pos), ten, idx: Uint32Array.from(idx) });
}

// The head comes from the one-piece skin of BodyParts3D 4.0, moved onto the Z-Anatomy body.
function loadHead() {
  const atlas = JSON.parse(fs.readFileSync(path.join(dir, 'atlas.json')));
  const p = atlas.parts.find((x) => x.name === 'Skin');
  const b = zlib.gunzipSync(fs.readFileSync(path.join(dir, `body-${p.chunk}.bin.gz`)));
  const src = new Float32Array(b.buffer.slice(b.byteOffset + p.positions, b.byteOffset + p.positions + p.vertexCount * 12));
  const idx = new Uint32Array(b.buffer.slice(b.byteOffset + p.indices, b.byteOffset + p.indices + p.indexCount * 4));
  const pos = [];
  for (let i = 0; i < idx.length; i += 3) {
    const t = [0, 1, 2].map((a) => [src[idx[i + a] * 3] * 100, src[idx[i + a] * 3 + 1] * 100 - 0.9, src[idx[i + a] * 3 + 2] * 100 + 0.8]);
    if (t.every(([, y, z]) => y > 151 - 0.42 * z) && t.some(([x]) => x > 0.02)) t.forEach((v) => pos.push(Math.max(-0.02, v[0]), v[1], v[2]));
  }
  return weld('head', 'Haut', new T.Float32BufferAttribute(pos, 3), new Float32Array(pos.length / 3));
}

function mergeParts(parts, name, group) {
  const pos = [], flag = [];
  parts.forEach((p) => p.idx.forEach((v) => { pos.push(p.pos[v * 3], p.pos[v * 3 + 1], p.pos[v * 3 + 2]); flag.push(p.ten[v]); }));
  return weld(name, group, new T.Float32BufferAttribute(pos, 3), flag);
}

function simplify(part, perCm2, maxError) {
  let area = 0;
  const v = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  for (let i = 0; i < part.idx.length; i += 3) {
    v.forEach((x, a) => x.fromArray(part.pos, part.idx[i + a] * 3));
    area += v[1].sub(v[0]).cross(v[2].sub(v[0])).length() / 2;
  }
  const target = Math.min(part.idx.length, Math.max(60, Math.round(area * perCm2)) * 3);
  const [idx] = MeshoptSimplifier.simplify(part.idx, part.pos, 3, target, maxError, ['ErrorAbsolute']);
  part.idx = idx;
  return part;
}

const muscles = load('MuscularSystem100.fbx', (n) => (NOT_MUSCLE.test(n) ? null : MUSCLE_RULES.find(([, re]) => re.test(n))?.[0]));
const bones = load('SkeletalSystem100.fbx', (n) => (BONE.test(n) ? 'Knochen' : null));
const skinParts = load('Regions of human body100.fbx', (n) => (SKIN.test(n) && !SKIN_NOT.test(n) ? 'Haut' : null));
const skin = mergeParts(skinParts, 'skin', 'Haut');
smooth(skin, 3);
const headSkin = loadHead();
closePatches(headSkin);
smooth(headSkin, 6);
const DENSITY = Number(process.env.DENSITY || 2.2);
const parts = [
  ...muscles.map((p) => simplify(p, p.group === 'Weitere' ? DENSITY * 0.7 : DENSITY, 0.12)),
  ...bones.map((p) => simplify(p, DENSITY * 0.5, 0.2)),
  simplify(skin, DENSITY * 1.2, 0.08), simplify(headSkin, DENSITY * 2, 0.04),
];

// ---------- light: how much sky does each vertex see, both body halves as blockers ----------
const tri = [];
for (const p of parts) for (let i = 0; i < p.idx.length; i += 3) {
  for (const a of [0, 1, 2]) { const v = p.idx[i + a] * 3; tri.push(p.pos[v], p.pos[v + 1], p.pos[v + 2]); }
  for (const a of [0, 2, 1]) { const v = p.idx[i + a] * 3; tri.push(-p.pos[v], p.pos[v + 1], p.pos[v + 2]); }
}
const world = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(tri, 3));
const bvh = new MeshBVH(world);
const RAYS = Number(process.env.RAYS || 48), FAR = 9;
const dirs = Array.from({ length: RAYS }, (_, i) => {     // cosine-weighted hemisphere
  const u = (i + 0.5) / RAYS, a = i * 2.399963;
  return [Math.sqrt(u) * Math.cos(a), Math.sqrt(u) * Math.sin(a), Math.sqrt(1 - u)];
});
const ray = new T.Ray(), N = new T.Vector3(), A = new T.Vector3(), B = new T.Vector3();
for (const p of parts) {
  const n = p.pos.length / 3; p.ao = new Float32Array(n).fill(-1); p.seen = new Uint8Array(n);
  for (const v of p.idx) {
    if (p.ao[v] >= 0) continue;
    N.fromArray(p.nor, v * 3).normalize();
    A.set(Math.abs(N.x) > 0.9 ? 0 : 1, Math.abs(N.x) > 0.9 ? 1 : 0, 0).cross(N).normalize(); B.crossVectors(N, A);
    let light = 0;
    for (const [x, y, z] of dirs) {
      ray.direction.set(0, 0, 0).addScaledVector(A, x).addScaledVector(B, y).addScaledVector(N, z).normalize();
      ray.origin.fromArray(p.pos, v * 3).addScaledVector(N, 0.12);
      const hit = bvh.raycastFirst(ray, T.DoubleSide);
      if (!hit) { p.seen[v] = 1; light++; } else light += Math.min(1, hit.distance / FAR);
    }
    p.ao[v] = light / RAYS;
  }
}

// ---------- drop what nobody can see, pack ----------
const verts = [], index = [], stats = {};
const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
for (const p of parts) {
  const map = new Map();
  for (let i = 0; i < p.idx.length; i += 3) {
    const t = [p.idx[i], p.idx[i + 1], p.idx[i + 2]];
    if (!t.some((v) => p.seen[v]) || t.every((v) => p.pos[v * 3] < 0)) continue;   // hidden, or drawn by the mirror image
    for (const v of t) {
      if (!map.has(v)) {
        map.set(v, verts.length);
        const pos = [0, 1, 2].map((a) => p.pos[v * 3 + a]);
        pos.forEach((x, a) => { lo[a] = Math.min(lo[a], x); hi[a] = Math.max(hi[a], x); });
        N.fromArray(p.nor, v * 3).normalize();
        verts.push({ pos, n: N.toArray(), g: GROUPS.indexOf(p.group), t: p.group === 'Haut' || p.group === 'Knochen' ? 0 : p.ten[v], ao: p.ao[v] });
      }
      index.push(map.get(v));
    }
    stats[p.group] = (stats[p.group] || 0) + 1;
  }
}
if (verts.length > 65535) throw new Error(`too many vertices: ${verts.length}`);
const header = Buffer.from(JSON.stringify({ groups: GROUPS, vertices: verts.length, indices: index.length, min: lo, max: hi }));
const pad = (4 - (header.length % 4)) % 4;
const head = Buffer.alloc(4); head.writeUInt32LE(header.length + pad);
const vb = Buffer.alloc(verts.length * 12);
verts.forEach((v, i) => {
  v.pos.forEach((x, a) => vb.writeUInt16LE(Math.round(((x - lo[a]) / (hi[a] - lo[a])) * 65535), i * 12 + a * 2));
  vb.writeUInt8(v.g, i * 12 + 6); vb.writeUInt8(Math.round(v.t * 255), i * 12 + 7);
  v.n.forEach((x, a) => vb.writeInt8(Math.round(x * 127), i * 12 + 8 + a)); vb.writeUInt8(Math.round(v.ao * 255), i * 12 + 11);
});
fs.writeFileSync(outFile, Buffer.concat([head, header, Buffer.alloc(pad, ' '), vb, Buffer.from(Uint16Array.from(index).buffer)]));
console.log({ vertices: verts.length, triangles: index.length / 3, bytes: fs.statSync(outFile).size, stats, min: lo, max: hi });
if (process.env.NAMES) console.log('inside out?', parts.filter((p) => { let v = 0; for (let i = 0; i < p.idx.length; i += 3) { A.fromArray(p.pos, p.idx[i] * 3); B.fromArray(p.pos, p.idx[i + 1] * 3); N.fromArray(p.pos, p.idx[i + 2] * 3); v += A.dot(B.cross(N)); } return v < 0; }).map((p) => p.name).join(' '));
if (process.env.NAMES) for (const g of GROUPS) console.log(g, parts.filter((p) => p.group === g).map((p) => p.name).join(' '));
