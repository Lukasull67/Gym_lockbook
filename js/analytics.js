// Derived numbers. Nothing here is stored: everything is computed from raw sets,
// so improving a formula later updates the whole history.

import { S, exById, isBodyweight, workoutById, activeSplit } from './store.js';
import { startOfWeek, daysBetween } from './util.js';
import { MUSCLES } from './data.js';

/** Epley estimate of the one-rep max. */
export const e1rm = (w, r) => (!w || !r ? null : r === 1 ? w : w * (1 + r / 30));

export const isWorking = (s) => s.type !== 'warmup';

/** All sessions of an exercise, newest first: [{ workout, date, sets }] */
export function sessionsFor(exId, { excludeWorkoutId, before } = {}) {
  const byW = new Map();
  for (const s of S.sets) {
    if (s.exerciseId !== exId || s.workoutId === excludeWorkoutId) continue;
    if (!byW.has(s.workoutId)) byW.set(s.workoutId, []);
    byW.get(s.workoutId).push(s);
  }
  const out = [];
  for (const [wid, sets] of byW) {
    const w = workoutById(wid);
    if (!w || (before && w.date >= before)) continue;
    out.push({ workout: w, date: w.date, sets: sets.sort((a, b) => a.order - b.order) });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

export const lastSession = (exId, excludeWorkoutId) => sessionsFor(exId, { excludeWorkoutId })[0] || null;
/** Last session outside a light week: the model for sets and targets. */
export const lastFullSession = (exId, excludeWorkoutId) => {
  const all = sessionsFor(exId, { excludeWorkoutId });
  return all.find((s) => !s.workout.deload) || all[0] || null;
};

/** Summary of one session's sets for an exercise. */
export function sessionStats(sets, ex) {
  const work = sets.filter(isWorking);
  const bw = isBodyweight(ex);
  let topWeight = null, bestE1rm = null, volume = 0, maxReps = 0, totalReps = 0, bestSet = null;
  for (const s of work) {
    const w = s.weight || 0;
    totalReps += s.reps || 0;
    maxReps = Math.max(maxReps, s.reps || 0);
    volume += w * (s.reps || 0);
    if (s.weight != null && (topWeight == null || s.weight > topWeight)) topWeight = s.weight;
    const e = bw ? null : e1rm(s.weight, s.reps);
    if (e != null && (bestE1rm == null || e > bestE1rm)) { bestE1rm = e; bestSet = s; }
  }
  if (bw && !bestSet) bestSet = work.reduce((b, s) => (!b || (s.reps || 0) > (b.reps || 0) ? s : b), null);
  return { topWeight, bestE1rm, volume, maxReps, totalReps, bestSet, setCount: work.length };
}

export const METRICS = {
  weight: { label: 'Gewicht', unit: 'kg', get: (st) => st.topWeight },
  e1rm: { label: 'e1RM', unit: 'kg', get: (st) => st.bestE1rm },
  rel: { label: 'Relativ', unit: '×', digits: 2, get: () => null },   // needs the bodyweight of that day, see relStrength
  volume: { label: 'Volumen', unit: 'kg', get: (st) => st.volume },
  reps: { label: 'Wdh.', unit: '', get: (st) => st.maxReps },
};

export const defaultMetric = (ex) => (isBodyweight(ex) ? 'reps' : 'weight');
export const metricsFor = (ex) => [...(isBodyweight(ex) ? ['reps', 'weight', 'volume'] : ['weight', 'e1rm', 'volume', 'reps']), ...(hasRel(ex) ? ['rel'] : [])];

// ---------- strength relative to bodyweight ----------
/** Bodyweight closest in time to a date, or null. */
export function bodyweightAt(date) {
  const t = +new Date(date);
  return S.bodyweight.reduce((b, x) => (!b || Math.abs(new Date(x.date) - t) < Math.abs(new Date(b.date) - t) ? x : b), null)?.kg ?? null;
}
/** Dumbbell weights are per hand and would not be comparable. */
export const hasRel = (ex) => S.bodyweight.length > 0 && !ex.perSide;
/** Estimated one-rep max ÷ bodyweight; for bodyweight exercises the body counts as weight. */
export function relStrength(ex, sets, date) {
  const kg = bodyweightAt(date);
  if (!kg) return null;
  const best = Math.max(0, ...sets.filter(isWorking).map((s) => e1rm(isBodyweight(ex) ? kg + (s.weight || 0) : s.weight, s.reps) || 0));
  return best ? best / kg : null;
}

/** Time series for charts (oldest first). */
export function series(exId, metric) {
  const ex = exById(exId);
  return sessionsFor(exId)
    .map((s) => ({ date: s.date, y: metric === 'rel' ? relStrength(ex, s.sets, s.date) : METRICS[metric].get(sessionStats(s.sets, ex)) }))
    .filter((p) => p.y != null && (metric !== 'weight' || p.y > 0 || !isBodyweight(ex)))
    .reverse();
}

/** All-time records for an exercise. */
export function records(exId, { excludeWorkoutId, before } = {}) {
  const ex = exById(exId);
  const r = { maxWeight: null, bestE1rm: null, maxReps: null, maxVolume: null, repsAtWeight: new Map() };
  for (const sess of sessionsFor(exId, { excludeWorkoutId, before })) {
    const st = sessionStats(sess.sets, ex);
    if (st.volume && (!r.maxVolume || st.volume > r.maxVolume.value)) r.maxVolume = { value: st.volume, date: sess.date };
    for (const s of sess.sets.filter(isWorking)) {
      const w = s.weight ?? 0;
      if (s.weight != null && (!r.maxWeight || s.weight > r.maxWeight.value)) r.maxWeight = { value: s.weight, reps: s.reps, date: sess.date };
      if (s.reps && (!r.maxReps || s.reps > r.maxReps.value)) r.maxReps = { value: s.reps, weight: s.weight, date: sess.date };
      const e = isBodyweight(ex) ? null : e1rm(s.weight, s.reps);
      if (e && (!r.bestE1rm || e > r.bestE1rm.value)) r.bestE1rm = { value: e, weight: s.weight, reps: s.reps, date: sess.date };
      r.repsAtWeight.set(w, Math.max(r.repsAtWeight.get(w) || 0, s.reps || 0));
    }
  }
  return r;
}

/**
 * Is this set a personal record compared to history plus earlier sets in the
 * current workout? Returns a short label or null.
 */
export function prFor(exId, set, { excludeWorkoutId, before, earlier = [] } = {}) {
  if (!set.reps || set.type === 'warmup') return null;
  const ex = exById(exId);
  const rec = records(exId, { excludeWorkoutId, before });
  const hasHistory = rec.maxReps || rec.maxWeight;
  if (!hasHistory) return null; // first time: nothing to beat yet
  for (const s of earlier.filter((x) => x.reps && x.type !== 'warmup')) {
    const w = s.weight ?? 0;
    if (s.weight != null && (!rec.maxWeight || s.weight > rec.maxWeight.value)) rec.maxWeight = { value: s.weight };
    if (!rec.maxReps || s.reps > rec.maxReps.value) rec.maxReps = { value: s.reps };
    const e = e1rm(s.weight, s.reps);
    if (e && (!rec.bestE1rm || e > rec.bestE1rm.value)) rec.bestE1rm = { value: e };
    rec.repsAtWeight.set(w, Math.max(rec.repsAtWeight.get(w) || 0, s.reps));
  }
  const w = set.weight ?? 0;
  if (isBodyweight(ex)) {
    if (w > 0 && (!rec.maxWeight || w > rec.maxWeight.value)) return 'Gewichtsrekord';
    if (!rec.maxReps || set.reps > rec.maxReps.value) return 'Wdh.-Rekord';
    return null;
  }
  if (set.weight != null && rec.maxWeight && set.weight > rec.maxWeight.value) return 'Gewichtsrekord';
  const e = e1rm(set.weight, set.reps);
  if (e && rec.bestE1rm && e > rec.bestE1rm.value + 0.01) return 'e1RM-Rekord';
  const prevReps = rec.repsAtWeight.get(w);
  if (prevReps != null && set.reps > prevReps) return 'Wdh.-Rekord';
  return null;
}

/** Chronological list of PR events across all exercises (for the overview). */
export function prTimeline() {
  const events = [];
  const best = new Map();
  for (const w of S.workouts) {
    const sets = S.sets.filter((s) => s.workoutId === w.id && isWorking(s)).sort((a, b) => a.order - b.order);
    const hitThisWorkout = new Set();
    for (const s of sets) {
      const ex = exById(s.exerciseId);
      if (!ex || !s.reps) continue;
      const val = isBodyweight(ex) ? s.reps : e1rm(s.weight, s.reps);
      if (val == null) continue;
      const prev = best.get(s.exerciseId);
      if (prev != null && val > prev + 0.01 && !hitThisWorkout.has(s.exerciseId)) {
        events.push({ date: w.date, workoutId: w.id, exerciseId: s.exerciseId, weight: s.weight, reps: s.reps, bw: isBodyweight(ex) });
        hitThisWorkout.add(s.exerciseId);
      }
      if (prev == null || val > prev) best.set(s.exerciseId, val);
    }
  }
  return events.reverse();
}

/** Per muscle group: working sets within the last `days` days, the exercises behind them, last training ever. */
export function muscleStats(days = 7) {
  const since = Date.now() - days * 86400000;
  const out = new Map(MUSCLES.map((name) => [name, { name, sets: 0, last: null, byEx: new Map() }]));
  for (const s of S.sets) {
    const w = workoutById(s.workoutId), ex = exById(s.exerciseId);
    if (!w || !ex || !isWorking(s)) continue;
    const recent = new Date(w.date) >= since;
    ex.muscles.forEach((name, i) => {
      const m = out.get(name);
      if (!m) return;
      if (!m.last || w.date > m.last) m.last = w.date;
      if (!recent) return;
      const n = i === 0 ? 1 : 0.5;
      m.sets += n; m.byEx.set(ex, (m.byEx.get(ex) || 0) + n);
    });
  }
  return [...out.values()].map(({ byEx, ...m }) => ({ ...m, exercises: [...byEx].map(([ex, sets]) => ({ ex, sets })).sort((a, b) => b.sets - a.sets) }));
}

/** Workouts per calendar week for the last n weeks (oldest first). */
export function workoutsPerWeek(n = 12) {
  const thisWeek = startOfWeek(new Date());
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const start = new Date(thisWeek); start.setDate(start.getDate() - i * 7);
    const end = new Date(start); end.setDate(end.getDate() + 7);
    const count = S.workouts.filter((w) => { const d = new Date(w.date); return d >= start && d < end; }).length;
    out.push({ start, count });
  }
  return out;
}

export function weekSummary() {
  const start = startOfWeek(new Date());
  const ws = S.workouts.filter((w) => new Date(w.date) >= start);
  const ids = new Set(ws.map((w) => w.id));
  let sets = 0, volume = 0;
  for (const s of S.sets) if (ids.has(s.workoutId) && isWorking(s)) { sets++; volume += (s.weight || 0) * (s.reps || 0); }
  const weeks = workoutsPerWeek(8).filter((w) => w.start >= startOfWeek(S.workouts[0]?.date || new Date()));
  const avg = weeks.length ? weeks.reduce((a, w) => a + w.count, 0) / weeks.length : 0;
  return { count: ws.length, sets, volume, avg };
}

export function workoutSummary(w) {
  const sets = S.sets.filter((s) => s.workoutId === w.id && isWorking(s));
  return {
    exercises: new Set(sets.map((s) => s.exerciseId)).size,
    sets: sets.length,
    volume: sets.reduce((a, s) => a + (s.weight || 0) * (s.reps || 0), 0),
  };
}

/** Everything the review of a workout shows. */
export function recap(w) {
  const sets = S.sets.filter((s) => s.workoutId === w.id).sort((a, b) => a.order - b.order), byEx = new Map(), muscles = {};
  for (const s of sets.filter(isWorking)) {
    const ex = exById(s.exerciseId);
    if (!ex) continue;
    if (!byEx.has(ex)) byEx.set(ex, []);
    byEx.get(ex).push(s);
    ex.muscles.forEach((m, i) => { muscles[m] = (muscles[m] || 0) + (i ? 0.5 : 1); });
  }
  const exercises = [...byEx].map(([ex, list]) => {
    const before = sessionsFor(ex.id, { before: w.date }).find((s) => !s.workout.deload);
    const now = sessionStats(list, ex).bestSet, then = before ? sessionStats(before.sets, ex).bestSet : null;
    // the best label an exercise earned, judged like during the workout
    const prs = list.map((s, i) => prFor(ex.id, s, { before: w.date, earlier: list.slice(0, i) })), at = prs.findLastIndex(Boolean);
    return { ex, now, then, pr: at < 0 ? null : { label: prs[at], set: list[at] } };
  });
  const prev = w.deload ? null : [...S.workouts].reverse().find((x) => x.date < w.date && !x.deload && (w.dayId ? x.dayId === w.dayId : x.dayName === w.dayName));
  return { ...workoutSummary(w), w, exercises, muscles, prev, before: prev ? workoutSummary(prev) : null };
}

/** Rotation: the day after the last trained day of this split. */
export function nextDay(split = activeSplit()) {
  if (!split || !split.days.length) return null;
  const last = [...S.workouts].reverse().find((w) => w.splitId === split.id && split.days.some((d) => d.id === w.dayId));
  if (!last) return split.days[0];
  const i = split.days.findIndex((d) => d.id === last.dayId);
  return split.days[(i + 1) % split.days.length];
}

export function lastTrainedDay(dayId) {
  const w = [...S.workouts].reverse().find((x) => x.dayId === dayId);
  return w ? w.date : null;
}

export const daysSinceLastWorkout = () =>
  S.workouts.length ? daysBetween(S.workouts[S.workouts.length - 1].date, new Date()) : null;
