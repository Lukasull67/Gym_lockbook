// Set recommender, v2: a small strength model instead of "+1 rep".
//
// Capacity: every set is turned into an estimated 1RM that includes the reps
// left in reserve (RIR): e1RM = weight × (1 + (reps + RIR) / 30)  (Epley).
// Sets logged without RIR are assumed to have ended ASSUMED_RIR reps short of failure.
//
// Before a workout (`baseline`):
//   1. Strength now  = max(last session, weighted average of the last 3) — a bad day
//      doesn't drag you down, a good day counts in full.
//   2. Break         = 10–21 days off: hold your level; after 3 weeks expect a little less (max −8 %).
//   3. Progression   = your own trend per session (regression over recent sessions),
//      clamped to 0.5–3 %; 1.5 % while there's little data; 0 on breaks and plateaus.
//   4. Targets       = reps you can do at the weight with TARGET_RIR left in reserve.
//      If that is above your rep range, the weight goes up by the step and the reps
//      are predicted for the new weight (e.g. 90×10 → 92,5×9, not ×6).
//   5. Later sets    = your personal fatigue curve: how much capacity you usually
//      lose from set 1 to set 2, 3 … (learned from your history, drop sets included).
//   6. Rep range     = set per exercise, otherwise inferred from your history when you
//      clearly train outside 6–10 (Seitheben ~14 → 12–16, Ham Curl ~4 → 3–7), otherwise 6–10.
//   7. Plateau       = no new best in the last 4 sessions → hint for a lighter week
//      or a different rep range.
//   8. Leichte Woche = weight −10 %, reps stay (`light`). Workouts of a light week are left out of the
//      strength model; plateaus are counted anew after it.
//
// During a workout (`adjustNext`): the finished set's capacity is compared with its
// target. The remaining sets are rescaled by that "form today" factor.
// Research basis: training close to failure (≈0–3 RIR) works well for hypertrophy
// (e.g. Refalo et al. 2023, Robinson et al. 2024); RIR-based autoregulation
// (Helms et al. 2016). Epley is less accurate above ~10–12 reps, so predictions
// are shown as ranges and the app stays conservative with little data.

import { exById, isBodyweight } from './store.js';
import { sessionsFor, isWorking } from './analytics.js';
import { fmt, fmtKg, daysBetween } from './util.js';
import { isLight, lightCount } from './deload.js';

export const DEFAULT_STEP = {
  Kurzhantel: 2, Langhantel: 2.5, Maschine: 2.5, Kabel: 2.5, 'Körpergewicht': 2.5, Sonstiges: 2.5,
};
export const DEFAULT_MIN = 6;
export const DEFAULT_MAX = 10;
export const TARGET_RIR = 1;   // aim: one rep left in reserve
export const ASSUMED_RIR = 1;  // sets logged without RIR
const BREAK_DAYS = 10;   // no progression after this many days off
const DETRAIN_DAYS = 21; // strength is largely kept for ~3 weeks; after that expect a bit less
const HISTORY_DAYS = 120;
const DEFAULT_GAIN = 0.015;

const clean = (n) => Math.round(n * 100) / 100;
const floorTo = (w, step) => clean(Math.floor(w / step + 1e-9) * step);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** Estimated 1RM including reps in reserve. */
export const capacity = (w, r, rir) => (w > 0 && r > 0 ? w * (1 + (r + (rir ?? ASSUMED_RIR)) / 30) : null);
/** Reps you can do at weight w with TARGET_RIR left (continuous). */
const repsAt = (cap, w) => (w > 0 ? 30 * (cap / w - 1) - TARGET_RIR : 0);

function recentSessions(exId, excludeWorkoutId) {
  const since = Date.now() - HISTORY_DAYS * 86400000;
  return sessionsFor(exId, { excludeWorkoutId })
    .map((s) => ({ ...s, work: s.sets.filter((x) => isWorking(x) && x.reps) }))
    .filter((s) => s.work.length && !s.workout.deload && new Date(s.date) >= since);
}
/** Days since the exercise was last trained; light weeks count as training. */
const daysOffOf = (exId, excludeWorkoutId) => daysBetween(sessionsFor(exId, { excludeWorkoutId })[0].date, new Date());
const lastLight = (exId) => sessionsFor(exId).find((s) => s.workout.deload)?.date || '';

/** Target of a light week. */
export function lighten(ex, { w, r }) {
  const step = config(ex).step, kg = w > 0 ? Math.max(step, clean(Math.round((w * 0.9) / step) * step)) : w;
  return { w: kg, r: isBodyweight(ex) ? Math.max(1, Math.round(r * 0.7)) : r };
}
const LIGHT_NOTE = 'Leichte Woche: weniger Gewicht, halb so viele Sätze. Hör auf, solange es sich leicht anfühlt';
const asLight = (ex, bl) => bl && { ...bl, targets: bl.targets.map((t) => lighten(ex, t)), reason: LIGHT_NOTE };

/** Rep range and weight step. Inferred from history for high-rep exercises. */
export function config(ex, sessions = null) {
  const step = ex?.increment || DEFAULT_STEP[ex?.equipment] || 2.5;
  if (ex?.repMin || ex?.repMax) {
    const min = ex.repMin || DEFAULT_MIN;
    return { min, max: Math.max(min, ex.repMax || DEFAULT_MAX), step, inferred: false };
  }
  const ss = (sessions || (ex ? recentSessions(ex.id) : [])).slice(0, 6);
  if (ss.length) {
    const m = Math.round(median(ss.map((s) => s.work[0].reps)));
    if (m >= DEFAULT_MAX + 2) return { min: m - 2, max: m + 2, step, inferred: true };
    if (m < DEFAULT_MIN - 1) return { min: Math.max(3, m - 1), max: m + 3, step, inferred: true };
  }
  return { min: DEFAULT_MIN, max: DEFAULT_MAX, step, inferred: false };
}

const sessionCap = (s) => Math.max(...s.work.map((x) => capacity(x.weight, x.reps, x.rir) || 0));

/** Strength model for an exercise (weighted exercises). */
export function model(exId, { excludeWorkoutId } = {}) {
  const ex = exById(exId);
  const sessions = recentSessions(exId, excludeWorkoutId);
  if (!ex || !sessions.length) return null;
  const caps = sessions.map(sessionCap);                 // newest first
  const w3 = [3, 2, 1].slice(0, Math.min(3, caps.length));
  const wavg = w3.reduce((a, w, i) => a + w * caps[i], 0) / w3.reduce((a, b) => a + b, 0);
  const strength = Math.max(caps[0], wavg);
  const daysOff = daysOffOf(exId, excludeWorkoutId);
  const onBreak = daysOff > BREAK_DAYS;
  const breakFactor = daysOff > DETRAIN_DAYS ? 1 - Math.min(0.08, 0.004 * (daysOff - DETRAIN_DAYS)) : 1;

  // plateau: no new best (+1 %) in the last 4 sessions
  const chrono = [...caps].reverse();
  let plateau = false;
  const light = lastLight(exId);
  if (chrono.length >= 5 && sessions[3].date > light) {   // a light week starts the count again
    const before = Math.max(...chrono.slice(0, -4));
    plateau = Math.max(...chrono.slice(-4)) <= before * 1.01;
  }
  // personal trend: linear regression of capacity per session
  let gain = DEFAULT_GAIN, trend = null;
  if (chrono.length >= 4) {
    const n = Math.min(chrono.length, 8), ys = chrono.slice(-n);
    const xm = (n - 1) / 2, ym = ys.reduce((a, b) => a + b, 0) / n;
    const slope = ys.reduce((a, y, x) => a + (x - xm) * (y - ym), 0) / ys.reduce((a, _, x) => a + (x - xm) ** 2, 0);
    trend = slope / ym;
    gain = clamp(trend, 0.005, 0.03);
  }
  if (onBreak || plateau) gain = 0;

  // fatigue curve: capacity of set i relative to set 1, averaged over recent sessions
  const ratios = [];
  sessions.slice(0, 5).forEach((s) => {
    const c1 = capacity(s.work[0].weight, s.work[0].reps, s.work[0].rir);
    s.work.forEach((x, i) => {
      const c = capacity(x.weight, x.reps, x.rir);
      if (c && c1) (ratios[i] ||= []).push(c / c1);
    });
  });
  const fatigue = (i) => (i === 0 ? 1 : ratios[i]?.length ? ratios[i].reduce((a, b) => a + b, 0) / ratios[i].length : 1 - 0.03 * i);

  return {
    ex, sessions, cfg: config(ex, sessions), strength, today: strength * breakFactor * (1 + gain),
    gain, trend, daysOff, onBreak, plateau, fatigue, confidence: sessions.length >= 4 ? 'gut' : sessions.length >= 2 ? 'mittel' : 'wenig Daten',
  };
}

/**
 * Targets for the working sets of an exercise.
 * Returns { targets: [{w, r}], reason, range: {lo, hi}, model } or null without history.
 */
export function baseline(exId, { count, excludeWorkoutId, light = isLight() } = {}) {
  const ex = exById(exId);
  if (!ex) return null;
  if (light) {
    const n = count ?? lightCount(recentSessions(exId, excludeWorkoutId)[0]?.work.length || 0);
    return asLight(ex, baseline(exId, { count: n, excludeWorkoutId, light: false }));
  }
  if (isBodyweight(ex)) return bodyweightBaseline(ex, { count, excludeWorkoutId });
  const m = model(exId, { excludeWorkoutId });
  if (!m) return null;
  const { min, max, step, inferred } = m.cfg;
  const last = m.sessions[0].work;
  const topW = Math.max(...last.map((s) => s.weight || 0));
  const top = last.find((s) => (s.weight || 0) === topW);
  if (!(topW > 0)) return null; // last session was logged without weight: nothing to base a target on

  // choose weight: go up while the predicted reps are above the range
  let w = topW, x = repsAt(m.today, w), k = 0;
  while (Math.round(x) > max && k < 4) { k++; w = clean(topW + k * step); x = repsAt(m.today, w); }
  if (k > 0 && x < min) { k--; w = clean(topW + k * step); x = repsAt(m.today, w); } // never jump past the range
  // below the range (e.g. after a long break): take weight off until the range fits again
  while (k === 0 && x < min - 0.5 && w - step > 0 && topW - w < 3 * step) { w = clean(w - step); x = repsAt(m.today, w); }
  const down = clean(topW - w);
  const r1 = Math.max(1, Math.round(x));
  const lo = Math.max(1, Math.floor(x)), hi = Math.max(lo, Math.ceil(x));

  const n = count ?? last.length;
  const targets = [];
  for (let i = 0; i < n; i++) {
    if (i === 0) { targets.push({ w, r: r1 }); continue; }
    const ls = last[i];
    const wi = ls && ls.weight != null && topW && ls.weight < topW * 0.98 ? floorTo(w * (ls.weight / topW), step) : w;
    targets.push({ w: wi, r: Math.max(1, Math.round(repsAt(m.today * m.fatigue(i), wi))) });
  }

  const rangeTxt = lo === hi ? `${lo}` : `${lo}–${hi}`;
  const parts = [k > 0
    ? `Letztes Mal ${fmtKg(topW)}×${top.reps} → +${fmtKg(clean(w - topW))} kg, realistisch ${rangeTxt} Wdh.`
    : down > 0
      ? `−${fmtKg(down)} kg, damit du in deinem Bereich ${min}–${max} bleibst: realistisch ${rangeTxt} Wdh.`
      : `Realistisch ${rangeTxt} Wdh. bei ${fmtKg(w)} kg`];
  if (m.onBreak) parts.push(m.daysOff > DETRAIN_DAYS ? `${m.daysOff} Tage Pause – etwas leichter einsteigen` : `${m.daysOff} Tage Pause – Niveau halten`);
  else if (m.plateau) parts.push('seit 4 Einheiten kein neuer Bestwert – probier eine leichte Woche oder einen anderen Wdh.-Bereich');
  else if (m.trend != null) parts.push(`dein Trend ${m.trend >= 0 ? '+' : ''}${fmt(m.trend * 100, 1)} % pro Einheit`);
  if (x < min - 0.5 && k === 0) parts.push(`unter deinem Bereich ${min}–${max}`);
  if (inferred) parts.push(`Bereich ${min}–${max} aus deinem Verlauf`);
  if (m.confidence === 'wenig Daten') parts.push('noch wenig Daten');
  return { targets, reason: parts.join(' · '), range: { lo, hi }, model: m };
}

function bodyweightBaseline(ex, { count, excludeWorkoutId }) {
  const sessions = recentSessions(ex.id, excludeWorkoutId);
  if (!sessions.length) return null;
  const { min, max, step } = config(ex, sessions);
  const work = sessions[0].work;
  const add = Math.max(0, ...work.map((s) => s.weight || 0));
  const daysOff = daysOffOf(ex.id, excludeWorkoutId);
  // reps to failure on the first set; with RIR logged this is more than the reps done
  const rtf = work[0].reps + (work[0].rir ?? ASSUMED_RIR);
  let w = add || null, r1, reason;
  if (work.every((s) => s.reps + (s.rir ?? ASSUMED_RIR) - TARGET_RIR >= max)) {
    w = clean(add + step); r1 = min;
    reason = `Alle Sätze ≥ ${max} Wdh. → +${fmtKg(step)} kg Zusatzgewicht`;
  } else if (daysOff > BREAK_DAYS) {
    r1 = Math.max(1, rtf - TARGET_RIR - (daysOff > DETRAIN_DAYS ? 1 : 0));
    reason = `${daysOff} Tage Pause – ${daysOff > DETRAIN_DAYS ? 'etwas leichter' : 'Niveau halten'}: ${r1} Wdh.`;
  } else {
    r1 = rtf - TARGET_RIR + 1;
    reason = `Letztes Mal ${work[0].reps} Wdh. → Ziel ${r1}`;
  }
  const n = count ?? work.length;
  const targets = Array.from({ length: n }, (_, i) => {
    if (i === 0 || !work[i]) return { w, r: i === 0 ? r1 : Math.max(1, r1 - i) };
    return { w, r: Math.max(1, r1 - Math.max(0, work[0].reps - work[i].reps)) };
  });
  return { targets, reason, range: { lo: r1, hi: r1 }, model: null };
}

/**
 * Recommendation for the next set after finishing one.
 * done = {w, r, rir}; base/nextBase = {w, r} (targets at TARGET_RIR).
 * Returns {w, r, reason} or null (= keep nextBase).
 */
export function adjustNext(exId, done, base, nextBase, setNo) {
  const ex = exById(exId);
  if (!ex || !base || !nextBase || !done?.r || !base.r || !nextBase.r) return null;
  const { min, max, step } = config(ex);
  const rirTxt = done.rir != null ? ` (${done.rir >= 3 ? '3+' : done.rir} in Reserve)` : '';

  if (isBodyweight(ex)) {
    if ((done.w || 0) !== (base.w || 0)) return null;
    const diff = done.r + (done.rir ?? ASSUMED_RIR) - (base.r + TARGET_RIR);
    if (diff === 0) return null;
    const r = Math.max(1, nextBase.r + diff);
    return { w: nextBase.w, r, reason: `Satz ${setNo}${rirTxt} ${diff > 0 ? 'stark' : 'schwächer'} → ${r} Wdh.` };
  }

  const eB = capacity(base.w, base.r, TARGET_RIR);
  const eA = capacity(done.w, done.r, done.rir);
  const eN = capacity(nextBase.w, nextBase.r, TARGET_RIR);
  if (!eB || !eA || !eN) return null;
  const f = eA / eB;
  if (Math.abs(f - 1) < 0.02) return null; // on target
  const e = eN * f;
  let w = nextBase.w, r = Math.round(repsAt(e, w)), reason;

  if (f > 1) {
    if (r > max) {
      w = clean(w + step);
      r = clamp(Math.round(repsAt(e, w)), min, max);
      reason = `Satz ${setNo}${rirTxt} stark → +${fmtKg(step)} kg`;
    } else {
      r = Math.max(r, nextBase.r);
      if (r === nextBase.r) return null;
      reason = `Satz ${setNo}${rirTxt} stark → ${r} Wdh.`;
    }
  } else {
    const muchWeaker = (r < min && nextBase.r >= min) || r < nextBase.r - 2 || r < 1;
    if (!muchWeaker) {
      r = Math.max(1, Math.min(r, nextBase.r));
      if (r === nextBase.r) return null;
      reason = `Satz ${setNo}${rirTxt} etwas schwächer → ${r} Wdh.`;
    } else {
      const target = Math.min(min, nextBase.r);
      w = floorTo(e / (1 + (target + TARGET_RIR) / 30), step);
      if (w >= nextBase.w) w = clean(nextBase.w - step);
      if (w <= 0) return null;
      r = clamp(Math.round(repsAt(e, w)), Math.min(min, nextBase.r), max);
      reason = `Heute schwächer${rirTxt} → −${fmtKg(clean(nextBase.w - w))} kg`;
    }
  }
  return { w, r, reason };
}
