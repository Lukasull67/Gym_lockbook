// In-memory state mirrored to IndexedDB (write-through).
// All data is loaded once at startup; analytics work on these arrays.

import * as db from './db.js';
import { uid, dayKey } from './util.js';
import { LIBRARY, TEMPLATES, SEED } from './data.js';

export const SCHEMA_VERSION = 2;

export const S = {
  exercises: [],
  splits: [],
  workouts: [],
  sets: [],
  bodyweight: [],
  plans: [],
  meta: {},
};

export async function load() {
  const [exercises, splits, workouts, sets, bodyweight, meta, plans] = await Promise.all(
    ['exercises', 'splits', 'workouts', 'sets', 'bodyweight', 'meta', 'plans'].map((s) => db.getAll(s))
  );
  Object.assign(S, { exercises, splits, workouts, sets, bodyweight, plans });
  S.meta = Object.fromEntries(meta.map((m) => [m.key, m.value]));
  sortAll();
  if (!S.meta.seeded) await seed();
}

function sortAll() {
  S.workouts.sort((a, b) => a.date.localeCompare(b.date));
  S.bodyweight.sort((a, b) => a.date.localeCompare(b.date));
  S.plans.sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
}

// ---------- meta ----------
export async function setMeta(key, value) {
  S.meta[key] = value;
  await db.put('meta', { key, value });
}

// ---------- exercises ----------
export const exById = (id) => S.exercises.find((e) => e.id === id);
export const exByName = (name) => {
  const n = name.trim().toLowerCase();
  return S.exercises.find((e) => e.name.toLowerCase() === n);
};
export const isBodyweight = (ex) => ex?.equipment === 'Körpergewicht';

export function newExercise(fields) {
  return {
    id: uid(),
    name: fields.name.trim(),
    muscles: fields.muscles || [],
    equipment: fields.equipment || 'Sonstiges',
    perSide: !!fields.perSide,
    increment: fields.increment ?? null, // weight step in kg (null = default for equipment)
    repMin: fields.repMin ?? null,       // target rep range (null = 6)
    repMax: fields.repMax ?? null,       // (null = 10)
    archived: false,
    createdAt: new Date().toISOString(),
  };
}

export async function saveExercise(ex) {
  const i = S.exercises.findIndex((e) => e.id === ex.id);
  if (i >= 0) S.exercises[i] = ex; else S.exercises.push(ex);
  await db.put('exercises', ex);
  return ex;
}

/** Find by name or create (from library defaults if available). */
export async function ensureExercise(name) {
  const found = exByName(name);
  if (found) return found;
  const lib = LIBRARY.find((l) => l.name.toLowerCase() === name.trim().toLowerCase());
  return saveExercise(newExercise(lib || { name }));
}

export async function deleteExercise(id) {
  S.exercises = S.exercises.filter((e) => e.id !== id);
  await db.del('exercises', id);
}

export const exerciseHasSets = (id) => S.sets.some((s) => s.exerciseId === id);

// ---------- splits ----------
export const splitById = (id) => S.splits.find((s) => s.id === id);
export function activeSplit() {
  return splitById(S.meta.activeSplitId) || S.splits.find((s) => !s.archived) || null;
}

export async function saveSplit(split) {
  const i = S.splits.findIndex((s) => s.id === split.id);
  if (i >= 0) S.splits[i] = split; else S.splits.push(split);
  await db.put('splits', split);
  return split;
}

export async function deleteSplit(id) {
  S.splits = S.splits.filter((s) => s.id !== id);
  await db.del('splits', id);
  if (S.meta.activeSplitId === id) {
    const next = S.splits.find((s) => !s.archived);
    await setMeta('activeSplitId', next?.id || null);
  }
}

export async function setActiveSplit(id) {
  const sp = splitById(id);
  if (sp?.archived) { sp.archived = false; await saveSplit(sp); }
  await setMeta('activeSplitId', id);
}

export const newDay = (name, items = []) => ({ id: uid(), name, items });
export const newItem = (exerciseId, targetSets = 3) => ({ exerciseId, targetSets });

export async function splitFromTemplate(tplId, nameOverride) {
  const tpl = TEMPLATES.find((t) => t.id === tplId);
  const days = [];
  for (const d of tpl.days) {
    const items = [];
    for (const n of d.items) items.push(newItem((await ensureExercise(n)).id));
    days.push(newDay(d.name, items));
  }
  return saveSplit({
    id: uid(),
    name: nameOverride || tpl.name,
    templateId: tpl.id,
    days,
    archived: false,
    createdAt: new Date().toISOString(),
  });
}

// ---------- workouts ----------
export const workoutById = (id) => S.workouts.find((w) => w.id === id);
export const setsOfWorkout = (wid) =>
  S.sets.filter((s) => s.workoutId === wid).sort((a, b) => a.order - b.order);

/** Insert or replace a workout together with all its sets. */
export async function saveWorkout(workout, sets) {
  const i = S.workouts.findIndex((w) => w.id === workout.id);
  if (i >= 0) S.workouts[i] = workout; else S.workouts.push(workout);
  S.sets = S.sets.filter((s) => s.workoutId !== workout.id).concat(sets);
  sortAll();
  await db.put('workouts', workout);
  await db.deleteByIndex('sets', 'workoutId', workout.id);
  await db.putMany('sets', sets);
}

export async function deleteWorkout(id) {
  S.workouts = S.workouts.filter((w) => w.id !== id);
  S.sets = S.sets.filter((s) => s.workoutId !== id);
  await db.del('workouts', id);
  await db.deleteByIndex('sets', 'workoutId', id);
}

// ---------- plans ----------
export const planById = (id) => S.plans.find((p) => p.id === id);

export async function savePlan(plan) {
  const i = S.plans.findIndex((p) => p.id === plan.id);
  if (i >= 0) S.plans[i] = plan; else S.plans.push(plan);
  sortAll();
  await db.put('plans', plan);
  return plan;
}

export async function deletePlan(id) {
  S.plans = S.plans.filter((p) => p.id !== id);
  await db.del('plans', id);
}

// ---------- bodyweight ----------
/** One value per day; day = 'YYYY-MM-DD', a second value replaces the first. */
export async function addBodyweight(kg, day = dayKey(new Date())) {
  const existing = S.bodyweight.find((b) => dayKey(b.date) === day);
  const date = day === dayKey(new Date()) ? new Date() : new Date(`${day}T08:00`);
  const entry = existing ? { ...existing, kg } : { id: uid(), date: date.toISOString(), kg };
  S.bodyweight = S.bodyweight.filter((b) => b.id !== entry.id).concat(entry);
  sortAll();
  await db.put('bodyweight', entry);
}
export async function deleteBodyweight(id) {
  S.bodyweight = S.bodyweight.filter((b) => b.id !== id);
  await db.del('bodyweight', id);
}

// ---------- backup ----------
export function exportData() {
  return {
    app: 'gym-logbook',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    exercises: S.exercises,
    splits: S.splits,
    workouts: S.workouts,
    sets: S.sets,
    bodyweight: S.bodyweight,
    plans: S.plans,
    // `cloud` holds the access token and must never leave the device
    meta: Object.entries(S.meta).filter(([k]) => k !== 'activeWorkout' && k !== 'cloud').map(([key, value]) => ({ key, value })),
  };
}

/** Replace all data. The automatic backup stays connected and uploads the imported data. */
export async function importData(data, cloud = S.meta.cloud && { ...S.meta.cloud, dirty: true }) {
  if (!data || data.app !== 'gym-logbook' || !Array.isArray(data.workouts)) {
    throw new Error('Diese Datei ist kein Gym-Logbook-Backup.');
  }
  if ((data.schemaVersion || 1) > SCHEMA_VERSION) {
    throw new Error('Das Backup stammt aus einer neueren App-Version.');
  }
  const meta = (data.meta || []).filter((m) => m.key !== 'cloud' && m.key !== 'activeWorkout');
  if (cloud) meta.push({ key: 'cloud', value: cloud });
  await db.replaceAll({ ...data, meta });
  await load();
}

export async function resetAll() {
  await db.replaceAll({});
  Object.assign(S, { exercises: [], splits: [], workouts: [], sets: [], bodyweight: [], plans: [], meta: {} });
  await seed();
}

// ---------- first start ----------
async function seed() {
  // exercise library
  const lib = LIBRARY.map((l) => newExercise(l));
  S.exercises = lib;
  await db.putMany('exercises', lib);

  // the user's current split
  const days = [];
  for (const d of SEED.split.days) {
    const items = [];
    for (const n of d.items) items.push(newItem((await ensureExercise(n)).id, 2));
    days.push(newDay(d.name, items));
  }
  const split = await saveSplit({
    id: uid(), name: SEED.split.name, templateId: 'ul', days, archived: false,
    createdAt: new Date().toISOString(),
  });
  await setMeta('activeSplitId', split.id);

  // imported Apple Notes sessions
  for (const w of SEED.workouts) {
    const day = days.find((d) => d.name === w.day);
    const workout = {
      id: uid(), date: new Date(w.date).toISOString(), splitId: split.id, dayId: day.id,
      dayName: w.day, durationMin: w.duration, note: 'Import aus Apple Notizen',
    };
    const sets = [];
    let order = 0;
    for (const [name, list] of w.exercises) {
      const ex = await ensureExercise(name);
      list.forEach((s) => sets.push({
        id: uid(), workoutId: workout.id, exerciseId: ex.id, order: order++,
        weight: s.weight, reps: s.reps, type: 'normal',
      }));
    }
    await saveWorkout(workout, sets);
  }
  await setMeta('seeded', true);
  await setMeta('installedAt', new Date().toISOString());
}
