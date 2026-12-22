// Leichte Woche (deload): 7 days with less weight and fewer sets, started by the user.
// Workouts done in it are marked `deload: true` and never lower your strength level.

import { S, setMeta } from './store.js';
import { dayKey } from './util.js';

const DAYS = 7;
const shift = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return dayKey(d); };

export const deload = () => S.meta.deload || null;
/** Is this day inside the light week? */
export const isLight = (date = new Date()) => { const d = deload(), k = dayKey(date); return !!d && k >= d.from && k <= d.until; };
export const startDeload = () => setMeta('deload', { from: dayKey(new Date()), until: shift(DAYS - 1) });
/** Ends the week now. The days before today still count as light. */
export const endDeload = () => setMeta('deload', { ...deload(), until: shift(-1) });

/** Half the working sets, rounded up. */
export const lightCount = (n) => Math.ceil(n / 2);
/** Keeps warm-ups and the first half of the working sets. */
export function lightSets(sets) {
  let left = lightCount(sets.filter((s) => s.type !== 'warmup').length);
  return sets.filter((s) => s.type === 'warmup' || left-- > 0);
}

export const snoozeDeload = () => setMeta('deloadSnooze', shift(14));
export const isSnoozed = () => (S.meta.deloadSnooze || '') > dayKey(new Date());
