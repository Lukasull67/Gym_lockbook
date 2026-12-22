// Warm-up sets and supersets: pure helpers for lists of exercises.

import { uid, fmtKg } from './util.js';
import { isBodyweight } from './store.js';
import { DEFAULT_STEP } from './recommend.js';
import { loadable, barOf } from './plates.js';

// ---------- warm-up ----------
const LIGHT = [[0.5, 8], [0.75, 4]];                   // share of the working weight, reps
const HEAVY = [[0.4, 8], [0.6, 5], [0.8, 2]];          // barbell from 100 kg

const rounder = (ex) => {
  const step = loadable(ex) ? 2.5 : ex.increment || DEFAULT_STEP[ex.equipment] || 2.5, min = loadable(ex) ? barOf(ex) || step : step;
  return (kg) => Math.max(min, Math.round((Math.round(kg / step) * step) * 100) / 100);
};

/** Warm-up sets [{ w, r }] for a working weight; empty when it is too light to need any. */
export function warmupFor(ex, kg) {
  if (!ex || isBodyweight(ex) || !(kg > 0)) return [];
  const round = rounder(ex), out = [];
  for (const [share, r] of loadable(ex) && kg >= 100 ? HEAVY : LIGHT) {
    const w = round(kg * share);
    if (w < kg * 0.9 && w > (out[out.length - 1]?.w || 0)) out.push({ w, r });
  }
  return out;
}
export const warmupText = (sets) => sets.map((s) => `${fmtKg(s.w)} × ${s.r}`).join(', ');

/** Last time's warm-up sets, moved to today's working weight. */
export function scaleWarmup(ex, warm, oldKg, newKg) {
  const round = rounder(ex);
  return warm.map((s) => ({ w: s.weight > 0 && oldKg > 0 && newKg > 0 && oldKg !== newKg ? round((s.weight * newKg) / oldKg) : s.weight, r: s.reps }));
}

// ---------- supersets ----------
// Neighbours with the same `ss` id belong together. Works for split days, plans and running workouts.

/** [first, last] index of the superset around i; first === last when there is none. */
export function groupAt(list, i) {
  const id = list[i]?.ss;
  let a = i, b = i;
  if (id) { while (a > 0 && list[a - 1].ss === id) a--; while (b < list.length - 1 && list[b + 1].ss === id) b++; }
  return [a, b];
}
export const inSuperset = (list, i) => { const [a, b] = groupAt(list, i); return b > a; };
export const linkedNext = (list, i) => !!list[i]?.ss && list[i + 1]?.ss === list[i].ss;

/** Joins i and i + 1 (with everything already joined to them). */
export function link(list, i) {
  const [a] = groupAt(list, i), [, b] = groupAt(list, i + 1), id = uid();
  for (let k = a; k <= b; k++) list[k].ss = id;
}
/** Cuts between i and i + 1. */
export function unlink(list, i) {
  const [a, b] = groupAt(list, i), left = uid(), right = uid();
  for (let k = a; k <= b; k++) list[k].ss = k <= i ? (i > a ? left : null) : (b > i + 1 ? right : null);
}
/** Takes one exercise out of its superset. */
export function leave(list, i) {
  if (linkedNext(list, i)) unlink(list, i);
  if (i > 0 && linkedNext(list, i - 1)) unlink(list, i - 1);
}

/** Exercise of the superset whose turn it is: fewest finished working sets first. null when all are done. */
export function turnOf(list, i) {
  const [a, b] = groupAt(list, i);
  const open = list.slice(a, b + 1).filter((e) => e.sets.some((s) => !s.done));
  const n = (e) => e.sets.filter((s) => s.done && s.type !== 'warmup').length;
  return open.reduce((best, e) => (!best || n(e) < n(best) ? e : best), null);
}
