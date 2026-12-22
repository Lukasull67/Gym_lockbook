// Which plates belong on the bar.

import { S, setMeta } from './store.js';

const SET = [20, 10, 5, 2.5, 1.25];                            // plates every gym has, kg
export const BARS = [20, 15, 10, 0];                           // bar weights to choose from, 0 = not counted

/** Exercises where plates are put on: null or { one: only one loaded end } */
export const loadable = (ex) => (ex?.equipment === 'Langhantel' ? { one: /t.?bar/i.test(ex.name) } : null);

/** Weight of the bar for this exercise: own choice, else a sensible start. */
export const barOf = (ex) => S.meta.bars?.[ex.id] ?? (loadable(ex)?.one ? 0 : /\bsz\b|curl|skull|french|stirn/i.test(ex.name) ? 10 : 20);
export const setBar = (ex, kg) => setMeta('bars', { ...S.meta.bars, [ex.id]: kg });

/**
 * plates per side for a total weight → { side: [20, 5], total: what is then on the bar, exact, light }
 * total is the closest loadable weight that is not heavier; light: total is below the bar itself.
 */
export function platesFor(total, bar, one = false) {
  const ends = one ? 1 : 2, side = [];
  let rest = Math.round(((total - bar) / ends) * 1000) / 1000;
  if (rest < 0) return { side, total: bar, exact: false, light: true };
  for (const p of SET) while (rest >= p - 0.001) { side.push(p); rest -= p; }
  return { side, total: bar + side.reduce((a, b) => a + b, 0) * ends, exact: rest < 0.001, light: false };
}
