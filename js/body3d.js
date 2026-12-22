// The muscle figure in Fortschritt › Muskeln: a standing body whose muscles light up by training.
// Drawing lives in 3d/stage.js, skeleton and skin weights in 3d/skeleton.js.

import { createStage, loadModel, lin, mix, calm } from './3d/stage.js';
import { skinWeights, REST_BONES } from './3d/skeleton.js';

const REST = { Haut: lin('#a9bccf'), Knochen: lin('#b4c2d0'), Weitere: lin('#7288a0') };
const IDLE = lin('#7288a0');                                   // muscle without training
const RAMP = [lin('#3277bb'), lin('#46a5f3'), lin('#84d0ff')]; // few … many sets, matches .legend in app.css
const ramp = (t) => (t < 0.5 ? mix(RAMP[0], RAMP[1], t * 2) : mix(RAMP[1], RAMP[2], t * 2 - 1));

// Angle that shows a muscle group best (0 = front, π = back).
const VIEW = { Rücken: Math.PI, Trizeps: Math.PI - 0.5, Beinbeuger: Math.PI, Gesäß: Math.PI, Waden: Math.PI, Schultern: -0.45, Unterarme: 0 };

/** Color and glow of every group. levels: { Brust: 0…1 }, selected: group that stands out */
export function groupColors(model, levels, selected = null) {
  const out = new Float32Array(56);
  model.groups.forEach((g, i) => {
    const t = levels[g] || 0;
    let c = REST[g] || (t ? ramp(t) : IDLE), glow = t ? 0.25 + 0.55 * t : 0;
    if (selected && g !== selected) { c = mix(c, lin('#3d5067'), 0.62); glow *= 0.25; }
    if (selected === g && !t) { c = lin('#8ea6bf'); glow = 0.2; }
    out.set([...c, glow], i * 4);
  });
  return out;
}

let skin;
/** Model and skin weights, made once and shared by all figures. */
export async function loadBody() { const model = await loadModel(); skin ||= skinWeights(model); return { model, skin }; }

/** Creates the figure. `onPick(groupName | null)` is called when the user taps it. */
export async function createBody({ onPick }) {
  const { model, skin } = await loadBody();
  let levels = {}, selected = null, want = groupColors(model, {});
  const shown = new Float32Array(want);
  const stage = createStage({
    model, skin, yaw: calm.matches ? 0 : -0.9,
    draw: (t) => t.body([REST_BONES, REST_BONES], shown),
    tick(dt) {
      const ease = calm.matches ? 1 : 1 - Math.exp(-9 * dt);
      let busy = false;
      for (let i = 0; i < want.length; i++) { const d = want[i] - shown[i]; if (Math.abs(d) > 0.002) { shown[i] += d * ease; busy = true; } }
      return busy;
    },
    onTap(x, y) { const g = pick(x, y); onPick(g && !(g in REST) ? g : null); },
  });
  const { canvas, view, wake, turn } = stage;
  view.goal = 0;
  const repaint = () => { want = groupColors(model, levels, selected); wake(); };

  /** Muscle group under a point of the canvas, nearest triangle wins. */
  function pick(x, y) {
    const R = stage.rotation(), [fx, fy, eye] = stage.camera(), { index, verts, groups, pos } = model, [cx, cy, cz] = view.center;
    const px = (x / canvas.clientWidth) * 2 - 1, py = 1 - (y / canvas.clientHeight) * 2;
    const n = model.vertices, sx = new Float32Array(n), sy = new Float32Array(n), sz = new Float32Array(n);
    let best = Infinity, hit = null;
    for (const side of [1, -1]) {
      for (let i = 0; i < n; i++) {
        const X = side * pos[i * 3] - cx, Y = pos[i * 3 + 1] - cy, Z = pos[i * 3 + 2] - cz;
        const d = eye - (R[2] * X + R[5] * Y + R[8] * Z);
        sx[i] = ((R[0] * X + R[3] * Y + R[6] * Z) * fx) / d; sy[i] = ((R[1] * X + R[4] * Y + R[7] * Z) * fy) / d; sz[i] = d;
      }
      for (let i = 0; i < index.length; i += 3) {
        const a = index[i], b = index[i + 1], c = index[i + 2];
        const w0 = (sx[b] - px) * (sy[c] - py) - (sx[c] - px) * (sy[b] - py);
        const w1 = (sx[c] - px) * (sy[a] - py) - (sx[a] - px) * (sy[c] - py);
        const w2 = (sx[a] - px) * (sy[b] - py) - (sx[b] - px) * (sy[a] - py);
        if (!((w0 >= 0 && w1 >= 0 && w2 >= 0) || (w0 <= 0 && w1 <= 0 && w2 <= 0))) continue;
        const z = (w0 * sz[a] + w1 * sz[b] + w2 * sz[c]) / (w0 + w1 + w2);
        if (z < best) { best = z; hit = groups[verts[a * 12 + 6]]; }
      }
    }
    return hit;
  }

  return {
    canvas,
    /** levels: { Brust: 0…1, … } */
    setLevels(l) { levels = l; repaint(); },
    select(g, { turn: move = true } = {}) { selected = g; repaint(); if (g && move) turn(VIEW[g] ?? 0); },
    /** Turns to where a muscle group is seen best. */
    face(g) { turn(VIEW[g] ?? 0); },
    /** Picture (2D canvas) from an angle with its own levels; the live figure stays as it is. */
    still(w, h, yaw, l) {
      const keep = view.yaw, colors = shown.slice();
      view.yaw = yaw; shown.set(groupColors(model, l));
      const out = stage.snapshot(w, h);
      view.yaw = keep; shown.set(colors);
      return out;
    },
    turn, wake, pick,
  };
}
