// The figure that shows how an exercise is done: body, equipment, endless repetition.

import { createStage, calm } from './3d/stage.js';
import { solve } from './3d/skeleton.js';
import { moveFor, between, parts } from './3d/moves.js';
import { floor } from './3d/gear.js';
import { loadBody, groupColors } from './body3d.js';

const UP = 1.25, HOLD = 0.35, DOWN = 1.9;                      // seconds of one repetition
const ease = (t) => t * t * (3 - 2 * t);

export async function createFigure() {
  const { model, skin } = await loadBody();
  let move = null, colors = groupColors(model, {}), clock = 0, playing = !calm.matches, bones = null, gear = [];
  const ground = floor();

  /** 0 = pose a, 1 = pose b */
  function phase() {
    const there = move.down ? DOWN : UP, back = move.down ? UP : DOWN, t = clock % (there + back + 2 * HOLD);
    if (t < HOLD) return 0;
    if (t < HOLD + there) return ease((t - HOLD) / there);
    if (t < 2 * HOLD + there) return 1;
    return 1 - ease((t - 2 * HOLD - there) / back);
  }
  function pose(t) { bones = solve(between(move.a, move.b, t)); gear = parts(move, bones); }

  const stage = createStage({
    model, skin,
    tick(dt) { if (!move) return false; if (playing) clock += dt; pose(phase()); return playing; },
    draw(t) {
      if (!bones) return;
      t.thing(ground.mesh, ground.matrix, ground.tint);
      gear.forEach((g) => t.thing(g.mesh, g.matrix, g.tint));
      t.body(bones, colors);
    },
  });

  /** Fits the whole movement into the picture. */
  function fit() {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const t of [0, 0.5, 1]) {
      const pair = solve(between(move.a, move.b, t));
      pair.forEach((h, i) => ['top', 'grip', 'elbow', 'knee', 'ankle', 'toe', 'hipMid', 'neck'].forEach((k) => h.pts[k].forEach((v, n) => { const x = n === 0 && i ? -v : v; lo[n] = Math.min(lo[n], x); hi[n] = Math.max(hi[n], x); })));
    }
    lo[1] = Math.min(lo[1], 0); hi[1] += 8;
    const v = stage.view, h = hi[1] - lo[1];
    v.center = [0, lo[1] + h / 2 - 30 * Math.sin(move.tilt ?? 0.1), (lo[2] + hi[2]) / 2];
    v.fit = Math.max(135, h * 1.12 + 10) + 70 * Math.sin(move.tilt ?? 0.1);
    v.wide = move.wide || Math.max(130, Math.hypot(hi[0] - lo[0], hi[2] - lo[2]) + 34);
  }

  return {
    canvas: stage.canvas,
    /** Shows an exercise; returns the movement or null when there is none. */
    show(ex) {
      move = moveFor(ex);
      if (!move) return null;
      colors = groupColors(model, Object.fromEntries(ex.muscles.map((m, i) => [m, i ? 0.3 : 1])));
      clock = 0; playing = !calm.matches;
      stage.view.home = stage.view.pitch = move.tilt ?? 0.1;
      stage.view.yaw = move.view ?? 0.7; stage.view.speed = 0; stage.view.goal = null;
      fit(); pose(0);
      stage.canvas.setAttribute('aria-label', `3D-Figur zeigt die Ausführung von ${ex.name}. ${move.cue}`);
      stage.wake();
      return move;
    },
    get playing() { return playing; },
    play(on = !playing) { playing = on; stage.wake(); return playing; },
    /** Jumps to a point of the movement (tests, still pictures). */
    freeze(t, yaw = stage.view.yaw) { playing = false; clock = t ? HOLD + (move.down ? DOWN : UP) : 0; stage.view.yaw = yaw; stage.wake(); },
    wake: stage.wake,
  };
}
