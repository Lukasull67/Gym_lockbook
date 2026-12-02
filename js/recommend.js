// Set recommender (double progression in a rep range, default 6–10).
//
// 1. Before the workout: `baseline()` turns the last session of an exercise
//    into targets for every working set.
//    - every top-weight set reached the top of the range -> +1 weight step, start at the bottom
//    - otherwise -> same weight, one more rep than last time on the first set
//    Later sets keep last time's fatigue pattern (rep drop-off and drop sets).
// 2. During the workout: `adjustNext()` compares a finished set with its
//    baseline target via estimated 1RM (Epley) and rescales the next sets:
//    clearly stronger -> more weight, slightly weaker -> fewer reps,
//    much weaker -> less weight so the rep range is still reachable.

import { exById, isBodyweight } from './store.js';
import { lastSession, isWorking, e1rm } from './analytics.js';
import { fmtKg } from './util.js';

export const DEFAULT_STEP = {
  Kurzhantel: 2, Langhantel: 2.5, Maschine: 2.5, Kabel: 2.5, 'Körpergewicht': 2.5, Sonstiges: 2.5,
};
export const DEFAULT_MIN = 6;
export const DEFAULT_MAX = 10;

export function config(ex) {
  const min = ex?.repMin || DEFAULT_MIN;
  const max = Math.max(min, ex?.repMax || DEFAULT_MAX);
  return { min, max, step: ex?.increment || DEFAULT_STEP[ex?.equipment] || 2.5 };
}

const clean = (n) => Math.round(n * 100) / 100;
const floorTo = (w, step) => clean(Math.floor(w / step + 1e-9) * step);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
/** Reps possible at weight w for a given 1RM estimate (inverse Epley). */
const repsAt = (e, w) => (w > 0 ? Math.floor(30 * (e / w - 1) + 1e-9) : 0);

/**
 * Targets for the working sets of an exercise, from its last session.
 * Returns { targets: [{w, r}], reason } or null when there is no history.
 */
export function baseline(exId, { count, excludeWorkoutId } = {}) {
  const ex = exById(exId);
  if (!ex) return null;
  const last = lastSession(exId, excludeWorkoutId);
  const work = (last?.sets || []).filter((s) => isWorking(s) && s.reps);
  if (!work.length) return null;
  const { min, max, step } = config(ex);
  const n = count ?? work.length;
  const bw = isBodyweight(ex);
  let first, reason;

  if (bw) {
    const add = Math.max(0, ...work.map((s) => s.weight || 0));
    const r1 = work[0].reps;
    if (work.every((s) => s.reps >= max)) {
      first = { w: clean(add + step), r: min };
      reason = `Alle Sätze ≥ ${max} Wdh. → +${fmtKg(step)} kg Zusatzgewicht`;
    } else {
      first = { w: add || null, r: r1 + 1 };
      reason = `Letztes Mal ${r1} Wdh. → Ziel ${r1 + 1}`;
    }
  } else {
    const topW = Math.max(...work.map((s) => s.weight || 0));
    const top = work.filter((s) => (s.weight || 0) === topW);
    const r1 = top[0].reps;
    if (top.every((s) => s.reps >= max)) {
      first = { w: clean(topW + step), r: min };
      reason = `Alle Sätze bei ${max}+ Wdh. → +${fmtKg(step)} kg`;
    } else if (r1 >= max) {
      first = { w: topW, r: max };
      reason = `Ziel: alle Sätze auf ${max} Wdh. bringen`;
    } else {
      first = { w: topW, r: r1 + 1 };
      reason = r1 + 1 < min ? `Letztes Mal ${r1} Wdh. → Ziel ${r1 + 1} (Richtung ${min})` : `Letztes Mal ${r1} Wdh. → Ziel ${r1 + 1}`;
    }
  }

  const ref = work[0];
  const targets = [];
  for (let i = 0; i < n; i++) {
    const ls = work[i];
    if (i === 0) { targets.push(first); continue; }
    if (!ls) { targets.push({ ...targets[i - 1] }); continue; }
    const repDrop = Math.max(0, ref.reps - ls.reps);
    if (!bw && ls.weight != null && ref.weight && ls.weight < ref.weight) {
      // drop set last time: keep the same relative weight
      targets.push({ w: floorTo(first.w * (ls.weight / ref.weight), step), r: ls.reps });
    } else {
      targets.push({ w: first.w, r: Math.max(1, first.r - repDrop) });
    }
  }
  return { targets, reason };
}

/**
 * Recommendation for the next set after finishing one.
 * done/base/nextBase are {w, r}; returns {w, r, reason} or null (= keep nextBase).
 */
export function adjustNext(exId, done, base, nextBase, setNo) {
  const ex = exById(exId);
  if (!ex || !base || !nextBase || !done?.r || !base.r || !nextBase.r) return null;
  const { min, max, step } = config(ex);

  if (isBodyweight(ex)) {
    const diff = done.r - base.r;
    if (diff === 0 || (done.w || 0) !== (base.w || 0)) return null;
    const r = Math.max(1, nextBase.r + diff);
    return { w: nextBase.w, r, reason: `Satz ${setNo} ${diff > 0 ? 'stark' : 'schwächer'} → ${r} Wdh.` };
  }

  const eB = e1rm(base.w, base.r), eA = e1rm(done.w, done.r), eN = e1rm(nextBase.w, nextBase.r);
  if (!eB || !eA || !eN) return null;
  const f = eA / eB;
  if (Math.abs(f - 1) < 0.025) return null; // on target
  const e = eN * f;
  let w = nextBase.w, r = repsAt(e, w), reason;

  if (f > 1) {
    if (r > max) {
      w = clean(w + step);
      r = clamp(repsAt(e, w), min, max);
      reason = `Satz ${setNo} stark → +${fmtKg(step)} kg`;
    } else {
      r = Math.max(r, nextBase.r);
      if (r === nextBase.r) return null;
      reason = `Satz ${setNo} stark → ${r} Wdh.`;
    }
  } else {
    const muchWeaker = (r < min && nextBase.r >= min) || r < nextBase.r - 2 || r < 1;
    if (!muchWeaker) {
      r = Math.max(1, Math.min(r, nextBase.r));
      if (r === nextBase.r) return null;
      reason = `Satz ${setNo} etwas schwächer → ${r} Wdh.`;
    } else {
      const target = Math.min(min, nextBase.r);
      w = floorTo(e / (1 + target / 30), step);
      if (w >= nextBase.w) w = clean(nextBase.w - step);
      if (w <= 0) return null;
      r = clamp(repsAt(e, w), Math.min(min, nextBase.r), max);
      reason = `Heute schwächer → −${fmtKg(clean(nextBase.w - w))} kg`;
    }
  }
  return { w, r, reason };
}
