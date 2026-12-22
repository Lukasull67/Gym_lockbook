// The 3D barbell: shows which plates go on each side, and turns gold for a new record.

import { createStage, calm } from './3d/stage.js';
import { barbell, dumbbell, disc, seg, box3, PLATES, GOLD, STEEL, DARK, tint } from './3d/gear.js';

const outBack = (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;

/** Barbell with plates that slide on. */
export function createBar() {
  let plates = [], one = false, clock = 0;
  const stage = createStage({
    yaw: 0.62, pitch: 0.16,
    tick(dt) { clock += dt; return clock < 0.45 + plates.length * 0.12; },
    draw(t) {
      const parts = one ? [] : barbell([0, 0, 0], { plates: [], inner: 24, len: 124 });
      if (one) parts.push(seg([-62, 0, 0], [62, 0, 0], 2.3, STEEL), seg([21.6, 0, 0], [24, 0, 0], 3.6, STEEL));
      let x = 24;
      plates.forEach((kg, i) => {
        const [r, w, c] = PLATES.get(kg), k = calm.matches ? 1 : Math.max(0, Math.min(1, (clock - i * 0.12) / 0.45));
        if (k > 0) for (const s of one ? [1] : [1, -1]) parts.push(disc([s * (x + (1 - outBack(k)) * 34), 0, 0], r, w, tint(c), [s, 0, 0]));
        x += w + 0.3;
      });
      if (plates.length) for (const s of one ? [1] : [1, -1]) parts.push(seg([s * x, 0, 0], [s * (x + 3), 0, 0], 3.7, DARK));
      parts.forEach((p) => t.thing(p.mesh, p.matrix, p.tint));
    },
  });
  Object.assign(stage.view, { center: [0, 0, 0], fit: 62, wide: 122 });
  return {
    canvas: stage.canvas, wake: stage.wake,
    load(list, single = false) {
      const same = single === one && list.length > plates.length && plates.every((p, i) => p === list[i]);
      clock = same ? plates.length * 0.12 : 0;               // only new plates slide on
      plates = list; one = single; stage.wake();
    },
  };
}

/** Golden bar or dumbbell with sparks for a new record; done() after the show. */
export function createTrophy() {
  let clock = 0, kind = 'dumbbell', done = null, sparks = [];
  const LONG = 2.4;
  const stage = createStage({
    pitch: 0.22,
    tick(dt) {
      clock += dt;
      stage.view.yaw = 0.5 + (1 - Math.exp(-2.2 * clock)) * Math.PI * 2;
      if (clock >= LONG && done) { const f = done; done = null; f(); }
      return !!done;
    },
    draw(t) {
      const k = Math.min(1, clock / 0.5), s = Math.max(0.01, outBack(k)), lift = Math.sin(clock * 2.4) * 1.2;
      const parts = kind === 'barbell' ? barbell([0, lift / s, 0], { plates: [20, 10], inner: 20, len: 92, gold: true }) : dumbbell([0, lift / s, 0], [1, 0, 0], { size: 2, gold: true });
      parts.forEach((p) => t.thing(p.mesh, p.matrix.map((v, i) => (i % 4 === 3 ? v : v * s)), p.tint));
      sparks.forEach(({ v, r }) => {
        const a = clock - 0.15, life = 1 - a / 1.7;
        if (a <= 0 || life <= 0) return;
        const p = [v[0] * a, v[1] * a - 34 * a * a, v[2] * a], b = box3(p, r * life, a * 6 + r);
        t.thing(b.mesh, b.matrix, GOLD);
      });
    },
  });
  Object.assign(stage.view, { center: [0, 0, 0], home: 0.22 });
  return {
    canvas: stage.canvas,
    show(what, onDone) {
      kind = what; done = onDone; clock = 0;
      Object.assign(stage.view, kind === 'barbell' ? { fit: 84, wide: 108 } : { fit: 62, wide: 74 });
      sparks = Array.from({ length: 34 }, (_, i) => { const a = i * 2.4, q = 26 + (i % 7) * 6; return { v: [Math.cos(a) * q, 22 + (i % 5) * 9, Math.sin(a) * q], r: 0.8 + (i % 3) * 0.45 }; });
      stage.wake();
    },
  };
}
