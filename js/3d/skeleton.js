// Skeleton of the figure: which vertex follows which bone, and how a pose turns into bone moves.
// Everything is computed in the space of the left body half (x > 0 = outwards); the right half is mirrored.
// Units: cm and degrees. y = up, z = where a standing figure looks.

export const V = {
  add: (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  unit: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  /** part of a that is at right angles to the unit vector n */
  off: (a, n) => V.unit(V.add(a, n, -V.dot(a, n))),
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  /** turns from a to b along an arc, length changes evenly */
  arc(a, b, t) {
    const la = V.len(a), lb = V.len(b), u = V.unit(a), w = V.unit(b), c = Math.max(-1, Math.min(1, V.dot(u, w))), g = Math.acos(c), l = la + (lb - la) * t;
    if (g < 0.01 || g > 3.1) return V.mul(V.unit(V.lerp(u, w, t)), l);
    return V.mul(V.add(V.mul(u, Math.sin((1 - t) * g) / Math.sin(g)), w, Math.sin(t * g) / Math.sin(g)), l);
  },
};
export const RAD = Math.PI / 180;

export const Q = {
  mul: (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
  axis: (n, deg) => { const s = Math.sin((deg * RAD) / 2); return [n[0] * s, n[1] * s, n[2] * s, Math.cos((deg * RAD) / 2)]; },
  rot: (q, p) => { const t = V.add(V.cross(q, p), p, q[3]); return V.add(p, V.cross(q, t), 2); },
  /** the turn that takes the frame (a0, b0) to (a1, b1); a, b are unit vectors at right angles */
  frame(a0, b0, a1, b1) {
    const c0 = V.cross(a0, b0), c1 = V.cross(a1, b1), m = (i, j) => a1[i] * a0[j] + b1[i] * b0[j] + c1[i] * c0[j];
    const [xx, yy, zz] = [m(0, 0), m(1, 1), m(2, 2)], tr = xx + yy + zz;
    if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; return [(m(2, 1) - m(1, 2)) / s, (m(0, 2) - m(2, 0)) / s, (m(1, 0) - m(0, 1)) / s, s / 4]; }
    if (xx > yy && xx > zz) { const s = Math.sqrt(1 + xx - yy - zz) * 2; return [s / 4, (m(0, 1) + m(1, 0)) / s, (m(0, 2) + m(2, 0)) / s, (m(2, 1) - m(1, 2)) / s]; }
    if (yy > zz) { const s = Math.sqrt(1 + yy - xx - zz) * 2; return [(m(0, 1) + m(1, 0)) / s, s / 4, (m(1, 2) + m(2, 1)) / s, (m(0, 2) - m(2, 0)) / s]; }
    const s = Math.sqrt(1 + zz - xx - yy) * 2; return [(m(0, 2) + m(2, 0)) / s, (m(1, 2) + m(2, 1)) / s, s / 4, (m(1, 0) - m(0, 1)) / s];
  },
};

// ---------- joints of the model at rest ----------
export const J = {
  hipMid: [0, 86, -0.7], waist: [0, 106, -2.5], neck: [0, 145.5, -3], clav: [2, 140, 2],
  shoulder: [16.2, 137.8, -2.5], elbow: [22.4, 110, -3.4], wrist: [26, 85.5, 1.5], grip: [27, 76.5, 6.5],
  knuckle: [26.7, 77.9, 3.8], finger: [27.2, 74.4, 5.6], hip: [7.6, 86, -0.7], knee: [7.7, 43.5, -2.5], ankle: [7.4, 8.9, -4], ball: [9.5, 2, 6],
};
export const BONES = ['pelvis', 'chest', 'head', 'clav', 'upperArm', 'forearm', 'forearmTurn', 'hand', 'fingerA', 'fingerB', 'thigh', 'shin', 'foot'];
const B = Object.fromEntries(BONES.map((n, i) => [n, i]));
const UPPER = V.len(V.sub(J.elbow, J.shoulder)), FORE = V.len(V.sub(J.wrist, J.elbow));
const THIGH = V.len(V.sub(J.knee, J.hip)), SHIN = V.len(V.sub(J.ankle, J.knee));
const HAND_AXIS = V.unit([5.5, -1, 0]);                        // through the knuckles, towards the thumb

// ---------- skin weights ----------
const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const along = (p, a, b) => { const d = V.sub(b, a); return V.dot(V.sub(p, a), d) / V.dot(d, d); };
const toLine = (p, a, b) => V.len(V.sub(p, V.lerp(a, b, Math.max(0, Math.min(1, along(p, a, b))))));

/** Four bones and weights per vertex, 8 bytes each. */
export function skinWeights(model) {
  const out = new Uint8Array(model.vertices * 8), G = model.groups;
  const ARM = new Set(['Bizeps', 'Trizeps', 'Unterarme']);
  for (let i = 0; i < model.vertices; i++) {
    const p = [model.pos[i * 3], model.pos[i * 3 + 1], model.pos[i * 3 + 2]], [x, y] = p, g = G[model.verts[i * 12 + 6]], w = new Float32Array(13);
    const nearArm = y > 108 ? toLine(p, J.shoulder, J.elbow) : toLine(p, J.elbow, J.wrist);
    const torso = (share) => {                                 // pelvis – chest – head, with soft changes
      const c = step(96, 117, y), h = step(143, 151, y);
      w[B.pelvis] += share * (1 - c); w[B.chest] += share * c * (1 - h); w[B.head] += share * c * h;
    };
    if (ARM.has(g) || (g === 'Haut' && x > 18 && y < 92) || (g === 'Knochen' && x > 13.5 && y < 142 && nearArm < 4.6)) {
      const top = g === 'Knochen' ? 1 : step(1.5, -5, along(p, J.elbow, J.shoulder) * UPPER - UPPER);
      const elbow = step(-4, 4, (along(p, J.shoulder, J.elbow) - 1) * UPPER), f = along(p, J.elbow, J.wrist), turn = step(0.12, 0.95, f), wrist = step(-2, 1.5, (f - 1) * FORE);
      const thumb = x > 30.2 && y > 75.5 && g === 'Haut', a = thumb ? 0 : step(1.2, -1.2, y - J.knuckle[1] - (x - J.knuckle[0]) * -0.24), b = thumb ? 0 : step(1, -1, y - J.finger[1] - (x - J.finger[0]) * -0.23);
      w[B.clav] = (1 - top); w[B.upperArm] = top * (1 - elbow);
      const low = top * elbow;
      w[B.forearm] = low * (1 - turn); w[B.forearmTurn] = low * turn * (1 - wrist);
      w[B.hand] = low * turn * wrist * (1 - a); w[B.fingerA] = low * wrist * a * (1 - b); w[B.fingerB] = low * wrist * a * b;
    } else if (g === 'Schultern') {
      const arm = step(143, 129, y + (x - 16) * -0.55);
      w[B.upperArm] = arm; w[B.clav] = 1 - arm;
    } else if (y > 88 && (g === 'Brust' || g === 'Rücken' || (g === 'Weitere' && y > 112) || g === 'Knochen')) {
      const arm = g === 'Knochen' ? 0 : step(8, 2.2, toLine(p, V.add(J.shoulder, [0, -2, 0]), J.elbow)) * 0.85;
      const blade = (1 - arm) * step(5, 13, x) * step(118, 134, y) * (g === 'Weitere' && y > 143 && x < 7 ? 0 : 0.8);
      w[B.upperArm] = arm; w[B.clav] = blade; torso(1 - arm - blade);
    } else if (y < 101 && g !== 'Bauch' && x < 24) {
      const front = p[2] > 0 ? 1 : 0, leg = g === 'Gesäß' ? step(98, 76, y + (x - 8) * -0.5) : g === 'Knochen' ? (y < 72 || (x > 6.5 && y < 88 && y < 84 + (x - 7) * 1.5) ? 1 : 0) : g === 'Rücken' ? 0 : step(95 - front * 2, 76, y);
      const knee = step(4.5, -4.5, y - J.knee[1]), foot = step(3, -2.5, y - J.ankle[1] - 2);
      w[B.pelvis] = 1 - leg; w[B.thigh] = leg * (1 - knee); w[B.shin] = leg * knee * (1 - foot); w[B.foot] = leg * knee * foot;
    } else torso(1);
    const best = [...w].map((v, k) => [v, k]).sort((a, b) => b[0] - a[0]).slice(0, 4), sum = best.reduce((s, [v]) => s + v, 0);
    let left = 255;
    best.forEach(([v, k], n) => { const b = n === 3 ? Math.max(0, left) : Math.min(left, Math.round((v / sum) * 255)); out[i * 8 + n] = k; out[i * 8 + 4 + n] = b; left -= b; });
    out[i * 8 + 4] += Math.max(0, 255 - out[i * 8 + 4] - out[i * 8 + 5] - out[i * 8 + 6] - out[i * 8 + 7]);
  }
  return out;
}

// ---------- pose → bones ----------
/** Second joint of a two-part limb: reaches from a to b, bends towards pole. Returns [middle, end]. */
function reach(a, b, l1, l2, pole) {
  const d = V.sub(b, a), dist = Math.max(Math.abs(l1 - l2) + 0.5, Math.min(l1 + l2 - 0.15, V.len(d))), u = V.unit(d);
  const x = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  return [V.add(V.add(a, u, x), V.off(pole, u), h), V.add(a, u, dist)];
}

/**
 * One body half. pose (already in the space of this half):
 *   hip [y, z], pelvis / chest / head: lean (0 upright, 90 face down, -90 on the back)
 *   Arm:  hand [out, up, front] from the shoulder in chest space, or handAt / handTo in world space (point / offset
 *         from the shoulder), elbow: direction the elbow points to
 *         or upper: direction of the upper arm + flex: elbow angle + bend: direction the forearm folds to
 *   thumb: direction in chest space, or twist: 0 palm up … 180 palm down
 *   fingers: world direction of the hand when it holds something fixed (then thumb is in world space too)
 *   Leg:  foot [x, y, z] (ankle) or ball [x, z] with tilt (heel up < 0), knee: direction
 *         or thigh / shin angles + abd
 */
function half(p) {
  const X = [1, 0, 0], up = (a) => [0, Math.cos(a * RAD), Math.sin(a * RAD)], front = (a) => [0, -Math.sin(a * RAD), Math.cos(a * RAD)];
  const bones = [], pts = {};
  const set = (name, q, rest, now) => { bones[B[name]] = { q, rest, now }; };
  const go = (name, r) => { const b = bones[B[name]]; return V.add(b.now, Q.rot(b.q, V.sub(r, b.rest))); };


  const hipMid = [0, p.hip[0], p.hip[1]];
  set('pelvis', Q.axis(X, p.pelvis), J.hipMid, hipMid);
  set('chest', Q.axis(X, p.chest), J.waist, go('pelvis', J.waist));
  set('head', Q.axis(X, p.head ?? p.chest * 0.6), J.neck, go('chest', J.neck));
  const cu = up(p.chest), cf = front(p.chest), world = (v) => V.add(V.add([v[0], 0, 0], cu, v[1]), cf, v[2]);

  // shoulder girdle follows the arm
  const s0 = go('chest', J.shoulder);
  const aim = p.upper ? world(p.upper) : p.handAt ? V.sub(p.handAt, s0) : p.handTo || world(p.hand);
  const a0 = V.unit(aim), lift = Math.max(0, Math.acos(Math.max(-1, Math.min(1, -V.dot(a0, cu)))) / RAD - 35) * 0.2 + (p.shrug || 0);
  set('clav', Q.mul(bones[B.chest].q, Q.mul(Q.axis([0, 0, 1], lift), Q.axis([0, 1, 0], -(p.reach ?? V.dot(a0, cf) * 9)))), J.clav, go('chest', J.clav));
  const s = go('clav', J.shoulder);
  let e, w, bend;                                               // bend: where the forearm folds to
  if (p.upper) {
    const u = V.unit(world(p.upper)); bend = V.off(world(p.bend || [0, 0, 1]), u);
    e = V.add(s, u, UPPER); w = V.add(e, V.add(V.mul(u, Math.cos(p.flex * RAD)), bend, Math.sin(p.flex * RAD)), FORE);
  } else {
    [e, w] = reach(s, p.handAt || V.add(s, p.handTo || world(p.hand)), UPPER, FORE, world(p.elbow || [0.3, -0.3, -1]));
    const u = V.unit(V.sub(e, s)); bend = V.dot(V.sub(w, e), u) > FORE * 0.998 ? V.mul(V.off(world(p.elbow || [0.3, -0.3, -1]), u), -1) : V.off(V.sub(w, e), u);
  }
  const u = V.unit(V.sub(e, s)), f = V.unit(V.sub(w, e)), n = V.cross(u, bend), fb = V.off(V.cross(n, f), f);
  const u0 = V.unit(V.sub(J.elbow, J.shoulder)), f0 = V.unit(V.sub(J.wrist, J.elbow)), z = [0, 0, 1];
  set('upperArm', Q.frame(u0, V.off(z, u0), u, bend), J.shoulder, s);
  const qf = Q.frame(f0, V.off(z, f0), f, fb);
  set('forearm', qf, J.elbow, e);
  let twist = p.twist ?? 0;                                    // pronation around the forearm
  if (p.thumb) {
    const t0 = V.off(Q.rot(qf, HAND_AXIS), f), t1 = V.off(p.fingers ? p.thumb : world(p.thumb), f);
    twist = Math.atan2(V.dot(V.cross(t0, t1), f), V.dot(t0, t1)) / RAD; if (twist < -60) twist += 360; if (twist > 210) twist -= 360;
  }
  set('forearmTurn', Q.mul(Q.axis(f, twist), qf), J.elbow, e);
  const qh = p.fingers ? Q.frame([0, -1, 0], X, p.fingers, V.off(p.thumb, p.fingers)) : bones[B.forearmTurn].q;
  set('hand', qh, J.wrist, w);
  const curl = p.fist ?? 1;
  set('fingerA', Q.mul(qh, Q.axis(HAND_AXIS, -42 * curl)), J.knuckle, go('hand', J.knuckle));
  set('fingerB', Q.mul(bones[B.fingerA].q, Q.axis(HAND_AXIS, -78 * curl)), J.finger, go('fingerA', J.finger));

  // leg
  const h = go('pelvis', J.hip);
  let k, a, kneeOut;
  if (p.thigh != null) {
    const abd = (p.abd || 0) * RAD, dir = (deg) => { const c = Math.cos(deg * RAD), d = Math.sin(deg * RAD); return [Math.sin(abd) * Math.max(Math.abs(c), Math.abs(d)), -c, d * Math.cos(abd)]; };
    const t = V.unit(dir(p.thigh)); k = V.add(h, t, THIGH);
    a = V.add(k, V.unit(dir(p.thigh - p.shin)), SHIN); kneeOut = V.off(V.unit([0, Math.sin(p.thigh * RAD), Math.cos(p.thigh * RAD)]), t);
  } else {
    let foot = p.foot;
    if (p.ball) { const q = Q.mul(Q.axis([0, 1, 0], p.toes ?? 10), Q.axis(X, -(p.tilt || 0))); foot = V.add([p.ball[0], p.ball[2] ?? J.ball[1], p.ball[1]], Q.rot(q, V.sub(J.ankle, J.ball))); }
    kneeOut = p.knee || [0.2, 0.1, 1];
    [k, a] = reach(h, foot, THIGH, SHIN, kneeOut);
  }
  const t = V.unit(V.sub(k, h)), c = V.unit(V.sub(a, k)), t0 = V.unit(V.sub(J.knee, J.hip)), c0 = V.unit(V.sub(J.ankle, J.knee));
  const kb = V.dot(c, t) > 0.998 ? V.mul(V.off(kneeOut, t), -1) : V.off(V.sub(a, k), t), kn = V.cross(t, kb), back = [0, 0, -1];
  set('thigh', Q.frame(t0, V.off(back, t0), t, kb), J.hip, h);
  set('shin', Q.frame(c0, V.off(back, c0), c, V.off(V.cross(kn, c), c)), J.knee, k);
  set('foot', p.thigh != null || p.point != null ? Q.mul(bones[B.shin].q, Q.axis(X, -(p.point ?? 0))) : Q.mul(Q.axis([0, 1, 0], p.toes ?? 10), Q.axis(X, -(p.tilt || 0))), J.ankle, a);

  Object.assign(pts, { hipMid, waist: go('pelvis', J.waist), neck: go('chest', J.neck), top: go('head', [0, 170, 0]), shoulder: s, elbow: e, wrist: w, grip: go('hand', J.grip), hip: h, knee: k, ankle: a, toe: go('foot', J.ball), thumb: V.unit(Q.rot(qh, HAND_AXIS)) });
  const r = new Float32Array(52), d = new Float32Array(52);
  bones.forEach(({ q, rest, now }, i) => {                     // p' = q·(p − rest) + now
    const m = V.sub(now, Q.rot(q, rest)), dual = Q.mul([m[0] / 2, m[1] / 2, m[2] / 2, 0], q);
    r.set(q, i * 4); d.set(dual, i * 4);
  });
  return { r, d, pts, go, turn: (name) => bones[B[name]].q };
}

/** pose may contain left: {…} and right: {…} for movements that are not the same on both sides. */
export function solve(pose) {
  const { left, right, ...both } = pose;
  const l = half({ ...both, ...left });
  return [l, left || right ? half({ ...both, ...right }) : l];
}

/** The body at rest, as the model was made. */
export const REST_BONES = (() => { const r = new Float32Array(52); for (let i = 0; i < 13; i++) r[i * 4 + 3] = 1; return { r, d: new Float32Array(52) }; })();
