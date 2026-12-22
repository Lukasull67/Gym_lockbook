// Small WebGL2 stage without a library: canvas, light, camera, turning by finger, and two kinds
// of things to draw: the body (skinned, see skeleton.js) and simple objects (bars, benches …).
// It only draws while something moves. Model format: tools/build-body.mjs, models/LICENSE.md.

const VIEW = `uniform mat3 uRot; uniform vec4 uCam; uniform vec3 uCenter;
out vec3 vNor, vPos; out vec4 vCol; out float vTendon, vLight;
void place(vec3 p, vec3 n) {
  p = uRot * (p - uCenter); vNor = uRot * n; vPos = p;
  float d = uCam.z - p.z;                       // distance to the eye
  gl_Position = vec4(p.x * uCam.x, p.y * uCam.y, (d - uCam.z) / 260.0 * d, d);
}`;

const BODY = `#version 300 es
in vec3 aPos; in vec2 aInfo; in vec4 aNor; in vec4 aBone, aWeight;
uniform vec3 uMin, uSize; uniform float uSide; uniform vec4 uColor[14];
uniform vec4 uBoneR[13], uBoneD[13];            // rigid moves as dual quaternions: joints keep their volume
${VIEW}
void main() {
  ivec4 b = ivec4(aBone + 0.5);
  vec4 r0 = uBoneR[b.x], r = r0 * aWeight.x, d = uBoneD[b.x] * aWeight.x;
  for (int i = 1; i < 4; i++) { vec4 q = uBoneR[b[i]]; float w = dot(q, r0) < 0.0 ? -aWeight[i] : aWeight[i]; r += q * w; d += uBoneD[b[i]] * w; }
  float len = length(r); r /= len; d /= len;
  vec3 p = uMin + aPos * uSize, n = aNor.xyz;
  p += 2.0 * cross(r.xyz, cross(r.xyz, p) + r.w * p) + 2.0 * (r.w * d.xyz - d.w * r.xyz + cross(r.xyz, d.xyz));
  n += 2.0 * cross(r.xyz, cross(r.xyz, n) + r.w * n);
  p.x *= uSide; n.x *= uSide;
  vCol = uColor[int(aInfo.x + 0.5)]; vTendon = aInfo.y / 255.0; vLight = aNor.w;
  place(p, n);
}`;

const THING = `#version 300 es
in vec3 aPos, aNor; uniform mat4 uModel; uniform vec4 uTint;
${VIEW}
void main() {
  vCol = uTint; vTendon = 0.0; vLight = 0.62;
  place((uModel * vec4(aPos, 1.0)).xyz, normalize(mat3(uModel) * aNor));
}`;

const FRAG = `#version 300 es
precision highp float;
in vec3 vNor, vPos; in vec4 vCol; in float vTendon, vLight;
uniform vec4 uCam; out vec4 frag;
void main() {
  vec3 v = normalize(vec3(0.0, 0.0, uCam.z) - vPos), n = normalize(vNor);
  if (dot(n, v) < 0.0) n = -n;
  float ao = clamp(vLight * 1.25, 0.0, 1.0); ao *= ao;
  vec3 base = mix(vCol.rgb, mix(vCol.rgb, vec3(0.62, 0.72, 0.82), 0.42), vTendon);
  vec3 key = normalize(vec3(-0.45, 0.7, 0.75)), fill = normalize(vec3(0.8, 0.1, 0.45));
  float k = max(dot(n, key), 0.0), f = max(dot(n, fill), 0.0);
  vec3 light = vec3(0.36, 0.46, 0.62) * (0.6 + 0.4 * n.y) + vec3(1.0, 0.98, 0.95) * k * 2.1 + vec3(0.45, 0.62, 0.8) * f * 0.65;
  float spec = pow(max(dot(n, normalize(key + v)), 0.0), 34.0) * 0.15;
  float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  vec3 c = base * light * (0.12 + 0.88 * ao) + spec * ao;
  c += base * vCol.a * (0.25 + 0.75 * ao);                                   // trained muscles glow
  c += mix(vec3(0.32, 0.55, 0.75), base, vCol.a) * rim * (0.35 + 0.5 * vCol.a) * ao;
  c *= 1.45;
  frag = vec4(pow(c / (1.0 + 0.12 * c), vec3(1.0 / 2.2)), 1.0);
}`;

export const lin = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
export const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
export const calm = matchMedia('(prefers-reduced-motion: reduce)');
const EYE = 520;                                               // camera distance in cm

let loading;
/** The body model, loaded once. */
export const loadModel = () => (loading ||= fetch('./models/body.bin').then(async (res) => {
  if (!res.ok) throw new Error(`Modell nicht geladen (${res.status})`);
  const buf = await res.arrayBuffer(), headBytes = new DataView(buf).getUint32(0, true), start = 4 + headBytes;
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, headBytes)));
  const n = head.vertices, size = head.max.map((m, i) => m - head.min[i]);
  const u16 = new Uint16Array(buf, start, n * 6), pos = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) pos[i] = head.min[i % 3] + (u16[((i / 3) | 0) * 6 + (i % 3)] / 65535) * size[i % 3];
  return { ...head, size, pos, verts: new Uint8Array(buf, start, n * 12), index: new Uint16Array(buf, start + n * 12, head.indices) };
}).catch((err) => { loading = null; throw err; }));

/**
 * Creates a canvas with its own scene.
 *   draw(tools)   called for every picture; tools.body({ sides, colors }), tools.thing(mesh, matrix, tint)
 *   tick(dt)      moves the scene, returns true while it wants more pictures
 *   onTap(x, y)   tap without turning, in canvas pixels
 */
export function createStage({ draw, tick, onTap, model, skin, yaw = 0, pitch = 0, label = '' }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'body3d'; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', label);
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
  if (!gl) throw new Error('WebGL2 fehlt');

  const view = { yaw, pitch, home: pitch, goal: null, speed: 0, center: [0, 86, 0.5], fit: 178, wide: 0 };
  let body, thing, meshes, dragging = false, frame = 0, last = 0, still = null;   // still: [w, h] while a snapshot is drawn

  function program(vert, attribs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, FRAG]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    attribs.forEach((n, i) => gl.bindAttribLocation(p, i, n));
    gl.linkProgram(p);
    const u = {};
    for (let i = 0; i < (gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0); i++) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  }
  const buffer = (target, data) => { gl.bindBuffer(target, gl.createBuffer()); gl.bufferData(target, data, gl.STATIC_DRAW); };
  const attrib = (i, n, type, norm, stride, at) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, type, norm, stride, at); };

  function setup() {
    gl.enable(gl.DEPTH_TEST);
    meshes = new Map();
    thing = program(THING, ['aPos', 'aNor']);
    if (!model) return;
    body = program(BODY, ['aPos', 'aInfo', 'aNor', 'aBone', 'aWeight']);
    body.vao = gl.createVertexArray(); gl.bindVertexArray(body.vao);
    buffer(gl.ARRAY_BUFFER, model.verts);
    attrib(0, 3, gl.UNSIGNED_SHORT, true, 12, 0); attrib(1, 2, gl.UNSIGNED_BYTE, false, 12, 6); attrib(2, 4, gl.BYTE, true, 12, 8);
    buffer(gl.ARRAY_BUFFER, skin);
    attrib(3, 4, gl.UNSIGNED_BYTE, false, 8, 0); attrib(4, 4, gl.UNSIGNED_BYTE, true, 8, 4);
    buffer(gl.ELEMENT_ARRAY_BUFFER, model.index);
    gl.bindVertexArray(null);
    gl.useProgram(body.p); gl.uniform3fv(body.u.uMin, model.min); gl.uniform3fv(body.u.uSize, model.size);
  }

  const rotation = () => {           // columns of Rx(pitch) · Ry(yaw)
    const c = Math.cos(view.yaw), s = Math.sin(view.yaw), a = Math.cos(view.pitch), b = Math.sin(view.pitch);
    return [c, b * s, -a * s, 0, a, b, s, -b * c, a * c];
  };
  const camera = () => {
    const aspect = still ? still[0] / still[1] : canvas.clientWidth / (canvas.clientHeight || 1), f = (2 * EYE) / Math.max(view.fit, view.wide / aspect);
    return [f / aspect, f, EYE, 0];
  };
  const useProgram = (prog) => {
    gl.useProgram(prog.p); gl.uniformMatrix3fv(prog.u.uRot, false, rotation());
    gl.uniform4fv(prog.u.uCam, camera()); gl.uniform3fv(prog.u.uCenter, view.center);
  };

  const tools = {
    /** sides: [left bones, right bones] as { r, d } in the space of the left half; colors: vec4 per group */
    body(sides, colors) {
      useProgram(body); gl.bindVertexArray(body.vao); gl.uniform4fv(body.u.uColor, colors);
      sides.forEach((b, i) => {
        gl.uniform1f(body.u.uSide, i ? -1 : 1); gl.uniform4fv(body.u.uBoneR, b.r); gl.uniform4fv(body.u.uBoneD, b.d);
        gl.drawElements(gl.TRIANGLES, model.indices, gl.UNSIGNED_SHORT, 0);
      });
    },
    thing(mesh, matrix, tint) {
      let m = meshes.get(mesh);
      if (!m) {
        m = { vao: gl.createVertexArray(), n: mesh.index.length }; meshes.set(mesh, m);
        gl.bindVertexArray(m.vao);
        buffer(gl.ARRAY_BUFFER, mesh.data); attrib(0, 3, gl.FLOAT, false, 24, 0); attrib(1, 3, gl.FLOAT, false, 24, 12);
        buffer(gl.ELEMENT_ARRAY_BUFFER, mesh.index);
      }
      useProgram(thing); gl.bindVertexArray(m.vao); gl.uniformMatrix4fv(thing.u.uModel, false, matrix); gl.uniform4fv(thing.u.uTint, tint);
      gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
    },
  };

  function picture(w, h) {
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    draw(tools);
  }
  /** The scene as a new 2D canvas, also while the stage is not on the page. */
  function snapshot(w, h) {
    const out = document.createElement('canvas'); out.width = w; out.height = h;
    still = [w, h]; canvas.width = w; canvas.height = h;
    picture(w, h);
    out.getContext('2d').drawImage(canvas, 0, 0);              // same task: the drawing buffer is still filled
    still = null; wake();
    return out;
  }

  function paint(now) {
    frame = 0;
    if (!canvas.isConnected || !canvas.clientWidth || document.hidden || gl.isContextLost()) { last = 0; return; }
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    let busy = false;
    if (!dragging) {
      if (Math.abs(view.speed) > 0.05) { view.yaw += view.speed * dt; view.speed *= Math.exp(-3.2 * dt); view.goal = null; busy = true; }
      else if (view.goal != null && Math.abs(view.goal - view.yaw) > 0.002) { view.yaw += (view.goal - view.yaw) * (1 - Math.exp(-5.5 * dt)); busy = true; }
      if (Math.abs(view.pitch - view.home) > 0.002) { view.pitch += (view.home - view.pitch) * (1 - Math.exp(-4 * dt)); busy = true; }
    }
    if (tick?.(dt)) busy = true;
    const dpr = Math.min(devicePixelRatio || 1, 2.5), w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    picture(w, h);
    if (busy) wake(); else last = 0;
  }
  const wake = () => { frame ||= requestAnimationFrame(paint); };

  let start = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary) return;
    start = { x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, t: e.timeStamp, moved: false };
    dragging = true; view.speed = 0; view.goal = null;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!start || !e.isPrimary) return;
    if (!start.moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6) return;
    start.moved = true;
    const dx = (e.clientX - start.lastX) * 0.011, dt = Math.max(0.004, (e.timeStamp - start.t) / 1000);
    view.yaw += dx; view.speed = view.speed * 0.6 + (dx / dt) * 0.4;
    if (e.pointerType === 'mouse') view.pitch = Math.max(-0.5, Math.min(0.7, view.pitch + (e.clientY - start.lastY) * 0.005));
    start.lastX = e.clientX; start.lastY = e.clientY; start.t = e.timeStamp;
    wake();
  });
  const release = (e) => {
    if (!start || !e.isPrimary) return;
    const tap = !start.moved && e.type === 'pointerup', idle = e.timeStamp - start.t > 80;
    start = null; dragging = false;
    if (idle || calm.matches || e.type === 'pointercancel') view.speed = 0;
    view.speed = Math.max(-9, Math.min(9, view.speed));
    if (tap) { const r = canvas.getBoundingClientRect(); onTap?.(e.clientX - r.left, e.clientY - r.top); }
    wake();
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => { setup(); wake(); });
  new ResizeObserver(wake).observe(canvas);
  document.addEventListener('visibilitychange', () => { last = 0; if (!document.hidden) wake(); });
  setup();

  /** Turns to an angle (0 = front, π = back) the shortest way round. */
  function turn(angle, now = false) {
    view.speed = 0; view.goal = view.yaw + Math.atan2(Math.sin(angle - view.yaw), Math.cos(angle - view.yaw));
    if (calm.matches || now) { view.yaw = view.goal; view.pitch = view.home; }
    wake();
  }
  return { canvas, view, wake, turn, snapshot, rotation, camera, EYE };
}

// ---------- simple meshes: turned parts along the x axis, boxes with round edges ----------
const pack = (v, i) => ({ data: new Float32Array(v), index: new Uint16Array(i) });

/** Turned part: profile = [[x, radius], …] from left to right. */
export function lathe(profile, steps = 28) {
  const v = [], idx = [];
  for (let s = 0; s < profile.length - 1; s++) {
    const [x0, r0] = profile[s], [x1, r1] = profile[s + 1], l = Math.hypot(x1 - x0, r1 - r0) || 1, nx = -(r1 - r0) / l, nr = (x1 - x0) / l, at = v.length / 6;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a);
      v.push(x0, r0 * c, r0 * d, nx, nr * c, nr * d, x1, r1 * c, r1 * d, nx, nr * c, nr * d);
      if (i < steps) { const k = at + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
  }
  return pack(v, idx);
}

/** Closed cylinder along x from x0 to x1 with a small bevel. */
export const rod = (x0, x1, r, bevel = Math.min(r, x1 - x0) * 0.18) => lathe([[x0, 0], [x0, r - bevel], [x0 + bevel, r], [x1 - bevel, r], [x1, r - bevel], [x1, 0]]);

export function box(w, h, d, r = 1.6) {
  const half = [w / 2, h / 2, d / 2], v = [], idx = [];
  r = Math.min(r, ...half);
  for (let axis = 0; axis < 3; axis++) for (const sign of [-1, 1]) {
    const [a, b] = [(axis + 1) % 3, (axis + 2) % 3], at = v.length / 6;
    const line = (k) => { const h2 = half[k]; return [-h2, -h2 + r * 0.3, -h2 + r, h2 - r, h2 - r * 0.3, h2]; };
    line(a).forEach((x) => line(b).forEach((y) => {
      const q = []; q[axis] = sign * half[axis]; q[a] = x; q[b] = y;
      const inner = q.map((c, k) => Math.max(-half[k] + r, Math.min(half[k] - r, c))), n = q.map((c, k) => c - inner[k]), l = Math.hypot(...n) || 1;
      v.push(...inner.map((c, k) => c + (n[k] / l) * r), ...n.map((c) => c / l));
    }));
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const k = at + i * 6 + j; idx.push(k, k + 1, k + 6, k + 1, k + 7, k + 6); }
  }
  return pack(v, idx);
}
