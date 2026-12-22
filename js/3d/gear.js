// Bars, dumbbells, benches and cables. Every part is { mesh, matrix, tint }.

import { lathe, rod, box, lin } from './stage.js';
import { V } from './skeleton.js';

const tint = (hex, glow = 0) => [...lin(hex), glow];
export const STEEL = tint('#b9c8d8'), DARK = tint('#33445a'), PAD = tint('#40566f'), FRAME = tint('#5d7189'), CABLE = tint('#d5e4f4', 0.3), RUBBER = tint('#2b3a4d'), FLOOR = tint('#17253a');
const GOLD = tint('#d8992c', 0.12);

/** matrix whose x axis points along dir */
export function frame(at, dir = [1, 0, 0], up = [0, 1, 0], s = [1, 1, 1]) {
  const x = V.unit(dir), z = V.unit(V.cross(x, Math.abs(V.dot(x, V.unit(up))) > 0.98 ? [0, 0, 1] : up)), y = V.cross(z, x);
  return [...V.mul(x, s[0]), 0, ...V.mul(y, s[1]), 0, ...V.mul(z, s[2]), 0, ...at, 1];
}
const cache = new Map();
const mesh = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };

/** round bar from a to b */
export const seg = (a, b, r = 1.4, t = STEEL) => { const d = V.sub(b, a); return { mesh: mesh('rod', () => rod(0, 1, 1, 0.0001)), matrix: frame(a, d, [0, 1, 0], [V.len(d) || 0.01, r, r]), tint: t }; };
/** padded box, leaning like a torso (0 upright, -90 flat) */
export const pad = (at, w, h, d, lean = 0, t = PAD) => { const a = (lean * Math.PI) / 180; return { mesh: mesh(`b${w},${h},${d}`, () => box(w, h, d, 2.2)), matrix: frame(at, [1, 0, 0], [0, Math.cos(a), Math.sin(a)]), tint: t }; };
export const floor = () => ({ mesh: mesh('floor', () => lathe([[-1.5, 0], [-1.5, 74], [-0.6, 75], [0, 74], [0, 0]], 64)), matrix: frame([0, 0, 0], [0, 1, 0], [0, 0, 1]), tint: FLOOR });

// ---------- plates and bars, sizes in cm ----------
/** kg → [radius, thickness, color] */
export const PLATES = new Map([[25, [22.5, 4.4, '#c8574f']], [20, [22.5, 3.8, '#3f7fd0']], [15, [20, 3.4, '#d9b54a']], [10, [16.5, 3, '#4da583']], [5, [12, 2.5, '#a3b3c4']], [2.5, [9.5, 2, '#5b6f88']], [1.25, [7.5, 1.6, '#8496a9']]]);
const plateMesh = (r, w) => mesh(`p${r},${w}`, () => lathe([[0, 2.6], [0, r * 0.36], [w * 0.22, r * 0.42], [w * 0.22, r * 0.78], [0, r * 0.84], [0, r - 0.7], [0.7, r], [w - 0.7, r], [w, r - 0.7], [w, r * 0.84], [w * 0.78, r * 0.78], [w * 0.78, r * 0.42], [w, r * 0.36], [w, 2.6]], 48));
export const disc = (at, r, w, t, dir = [1, 0, 0]) => ({ mesh: plateMesh(r, w), matrix: frame(at, dir), tint: t });

/**
 * Loaded barbell around the middle point.
 *   plates: kg per side, inner first; len: full length; inner: half of the free part between the sleeves
 */
export function barbell(mid, { plates = [20], len = 190, inner = 60, dir = [1, 0, 0], plain = false, gold = false } = {}) {
  const at = (x) => V.add(mid, V.unit(dir), x), out = [seg(at(-len / 2), at(len / 2), 1.45, gold ? GOLD : STEEL)];
  for (const s of [1, -1]) {
    const d = V.mul(V.unit(dir), s);
    out.push(seg(at(s * (inner - 2.4)), at(s * inner), 3.6, gold ? GOLD : STEEL), seg(at(s * inner), at((s * len) / 2), 2.3, gold ? GOLD : STEEL));
    let x = inner;
    for (const kg of plates) { const [r, w, c] = PLATES.get(kg); out.push(disc(at(s * x), r, w, gold ? GOLD : plain ? DARK : tint(c), d)); x += w + 0.25; }
    if (plates.length) out.push(seg(at(s * (x + 0.2)), at(s * (x + 3)), 3.7, gold ? GOLD : DARK));
  }
  return out;
}

/** Round dumbbell; size 0.7 … 1.3 follows the weight. */
export function dumbbell(at, dir, { size = 0.9, gold = false } = {}) {
  const head = mesh('db', () => lathe([[6.2, 0], [6.2, 5.4], [7, 6.6], [8.2, 7.4], [13.6, 7.4], [14.8, 6.6], [15.4, 5.2], [15.4, 0]], 40));
  const grip = mesh('dbg', () => lathe([[-6.4, 1.5], [-3.4, 1.55], [0, 1.9], [3.4, 1.55], [6.4, 1.5]], 24));
  const s = [0.82 + size * 0.2, size, size];
  return [{ mesh: grip, matrix: frame(at, dir), tint: gold ? GOLD : STEEL }, ...[1, -1].map((k) => ({ mesh: head, matrix: frame(at, V.mul(dir, k), [0, 1, 0], s), tint: gold ? GOLD : DARK }))];
}
export { GOLD, tint };
/** small turning cube */
export const box3 = (at, r, turn) => ({ mesh: mesh('spark', () => box(2, 2, 2, 0.3)), matrix: frame(at, [Math.cos(turn), Math.sin(turn), 0.4], [0, 1, 0], [r, r, r]), tint: GOLD });
