// 3D muscle figure: small WebGL2 renderer without a library.
// One half of the body is stored in models/body.bin and drawn twice (mirrored).
// File format and data source: tools/build-body.mjs, models/LICENSE.md.

const VERT = `#version 300 es
in vec3 aPos; in vec2 aInfo; in vec4 aNor;
uniform vec3 uMin, uSize; uniform float uSide; uniform mat3 uRot; uniform vec4 uCam;
uniform vec4 uColor[14];
out vec3 vNor, vPos; out vec4 vCol; out float vTendon, vLight;
void main() {
  vec3 p = uMin + aPos * uSize; p.x *= uSide; p.y -= 86.0; p.z -= 0.5;
  vec3 n = aNor.xyz; n.x *= uSide;
  p = uRot * p; vNor = uRot * n; vPos = p;
  vCol = uColor[int(aInfo.x + 0.5)]; vTendon = aInfo.y / 255.0; vLight = aNor.w;
  float d = uCam.z - p.z;                       // distance to the eye
  gl_Position = vec4(p.x * uCam.x, p.y * uCam.y, (d - uCam.z) / 60.0 * d, d);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec3 vNor, vPos; in vec4 vCol; in float vTendon, vLight;
uniform vec4 uCam; out vec4 frag;
void main() {
  vec3 v = normalize(vec3(0.0, 0.0, uCam.z) - vPos), n = normalize(vNor);
  float back = dot(n, v); if (back < 0.0) n = -n;
  float ao = clamp(vLight * 1.25, 0.0, 1.0); ao *= ao;
  vec3 base = mix(vCol.rgb, mix(vCol.rgb, vec3(0.62, 0.72, 0.82), 0.55), vTendon);
  vec3 key = normalize(vec3(-0.45, 0.7, 0.75)), fill = normalize(vec3(0.8, 0.1, 0.45));
  float k = max(dot(n, key), 0.0), f = max(dot(n, fill), 0.0);
  vec3 light = vec3(0.36, 0.46, 0.62) * (0.6 + 0.4 * n.y) + vec3(1.0, 0.98, 0.95) * k * 2.1 + vec3(0.45, 0.62, 0.8) * f * 0.65;
  float spec = pow(max(dot(n, normalize(key + v)), 0.0), 34.0) * 0.22;
  float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  vec3 c = base * light * (0.12 + 0.88 * ao) + spec * ao;
  c += base * vCol.a * (0.25 + 0.75 * ao);                                   // trained muscles glow
  c += mix(vec3(0.32, 0.55, 0.75), base, vCol.a) * rim * (0.35 + 0.5 * vCol.a) * ao;
  c *= 1.45;
  frag = vec4(pow(c / (1.0 + 0.12 * c), vec3(1.0 / 2.2)), 1.0);
}`;

const lin = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
const REST = { Haut: lin('#a9bccf'), Knochen: lin('#b4c2d0'), Weitere: lin('#7288a0') };
const IDLE = lin('#7288a0');                                   // muscle without training
const RAMP = [lin('#3277bb'), lin('#46a5f3'), lin('#84d0ff')]; // few … many sets, matches .legend in app.css
const ramp = (t) => (t < 0.5 ? mix(RAMP[0], RAMP[1], t * 2) : mix(RAMP[1], RAMP[2], t * 2 - 1));

// Angle that shows a muscle group best (0 = front, π = back).
const VIEW = { Rücken: Math.PI, Trizeps: Math.PI - 0.5, Beinbeuger: Math.PI, Gesäß: Math.PI, Waden: Math.PI, Schultern: -0.45, Unterarme: 0 };
const EYE = 520, FIT = 178;                                    // camera distance and visible height in cm

let model;
async function loadModel() {
  const res = await fetch('./models/body.bin');
  if (!res.ok) throw new Error(`Modell nicht geladen (${res.status})`);
  const buf = await res.arrayBuffer();
  const headBytes = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, headBytes)));
  const start = 4 + headBytes;
  return { ...head, verts: new Uint8Array(buf, start, head.vertices * 12), index: new Uint16Array(buf, start + head.vertices * 12, head.indices), u16: new Uint16Array(buf, start, head.vertices * 6), size: head.max.map((m, i) => m - head.min[i]) };
}

/** Creates the figure. `onPick(groupName | null)` is called when the user taps it. */
export async function createBody({ onPick }) {
  model ||= await loadModel();
  const canvas = document.createElement('canvas');
  canvas.className = 'body3d';
  canvas.setAttribute('role', 'img');
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
  if (!gl) throw new Error('WebGL2 fehlt');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  let u, yaw = calm.matches ? 0 : -0.9, pitch = 0, goal = 0, speed = 0, dragging = false, frame = 0, last = 0;
  let levels = {}, selected = null;
  const shown = new Float32Array(model.groups.length * 4), want = new Float32Array(model.groups.length * 4);

  function setup() {
    const shader = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, shader(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, FRAG));
    ['aPos', 'aInfo', 'aNor'].forEach((n, i) => gl.bindAttribLocation(p, i, n));
    gl.linkProgram(p); gl.useProgram(p);
    u = Object.fromEntries(['uMin', 'uSize', 'uSide', 'uRot', 'uCam', 'uColor'].map((n) => [n, gl.getUniformLocation(p, n)]));
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, model.verts, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, model.index, gl.STATIC_DRAW);
    [0, 1, 2].forEach((i) => gl.enableVertexAttribArray(i));
    gl.vertexAttribPointer(0, 3, gl.UNSIGNED_SHORT, true, 12, 0);
    gl.vertexAttribPointer(1, 2, gl.UNSIGNED_BYTE, false, 12, 6);
    gl.vertexAttribPointer(2, 4, gl.BYTE, true, 12, 8);
    gl.uniform3fv(u.uMin, model.min); gl.uniform3fv(u.uSize, model.size);
    gl.enable(gl.DEPTH_TEST);
  }

  const rotation = () => {           // columns of Rx(pitch) · Ry(yaw)
    const c = Math.cos(yaw), s = Math.sin(yaw), a = Math.cos(pitch), b = Math.sin(pitch);
    return [c, b * s, -a * s, 0, a, b, s, -b * c, a * c];
  };
  const camera = () => { const f = (2 * EYE) / FIT; return [f * (canvas.clientHeight / (canvas.clientWidth || 1)), f, EYE, 0]; };

  function draw(now) {
    frame = 0;
    if (!canvas.isConnected || !canvas.clientWidth || gl.isContextLost()) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    let busy = false;
    if (!dragging) {
      if (Math.abs(speed) > 0.05) { yaw += speed * dt; speed *= Math.exp(-3.2 * dt); goal = null; busy = true; }
      else if (goal != null && Math.abs(goal - yaw) > 0.002) { yaw += (goal - yaw) * (1 - Math.exp(-5.5 * dt)); busy = true; }
      if (Math.abs(pitch) > 0.002) { pitch *= Math.exp(-4 * dt); busy = true; }
    }
    const ease = calm.matches ? 1 : 1 - Math.exp(-9 * dt);
    for (let i = 0; i < want.length; i++) { const d = want[i] - shown[i]; if (Math.abs(d) > 0.002) { shown[i] += d * ease; busy = true; } }

    const dpr = Math.min(devicePixelRatio || 1, 2.5);
    const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix3fv(u.uRot, false, rotation()); gl.uniform4fv(u.uCam, camera()); gl.uniform4fv(u.uColor, shown);
    for (const side of [1, -1]) { gl.uniform1f(u.uSide, side); gl.drawElements(gl.TRIANGLES, model.indices, gl.UNSIGNED_SHORT, 0); }
    if (busy) wake(); else last = 0;
  }
  const wake = () => { frame ||= requestAnimationFrame(draw); };

  function paint() {
    model.groups.forEach((g, i) => {
      const t = levels[g] || 0;
      let c = REST[g] || (t ? ramp(t) : IDLE), glow = t ? 0.25 + 0.55 * t : 0;
      if (selected && g !== selected) { c = mix(c, lin('#3d5067'), 0.62); glow *= 0.25; }
      if (selected === g && !t) { c = lin('#8ea6bf'); glow = 0.2; }
      want.set([...c, glow], i * 4);
    });
    wake();
  }

  function turn(angle) {             // shortest way round
    speed = 0; goal = yaw + Math.atan2(Math.sin(angle - yaw), Math.cos(angle - yaw));
    if (calm.matches) { yaw = goal; pitch = 0; }
    wake();
  }

  /** Muscle group under a point of the canvas, nearest triangle wins. */
  function pick(x, y) {
    const R = rotation(), [fx, fy] = camera(), { min, size, u16, index, verts, groups } = model;
    const px = (x / canvas.clientWidth) * 2 - 1, py = 1 - (y / canvas.clientHeight) * 2;
    const n = model.vertices, sx = new Float32Array(n), sy = new Float32Array(n), sz = new Float32Array(n);
    let best = Infinity, hit = null;
    for (const side of [1, -1]) {
      for (let i = 0; i < n; i++) {
        const X = side * (min[0] + (u16[i * 6] / 65535) * size[0]), Y = min[1] + (u16[i * 6 + 1] / 65535) * size[1] - 86, Z = min[2] + (u16[i * 6 + 2] / 65535) * size[2] - 0.5;
        const d = EYE - (R[2] * X + R[5] * Y + R[8] * Z);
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

  let start = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary) return;
    start = { x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, t: e.timeStamp, moved: false };
    dragging = true; speed = 0; goal = null;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!start || !e.isPrimary) return;
    if (!start.moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6) return;
    start.moved = true;
    const dx = (e.clientX - start.lastX) * 0.011, dt = Math.max(0.004, (e.timeStamp - start.t) / 1000);
    yaw += dx; speed = speed * 0.6 + (dx / dt) * 0.4;
    if (e.pointerType === 'mouse') pitch = Math.max(-0.5, Math.min(0.5, pitch + (e.clientY - start.lastY) * 0.005));
    start.lastX = e.clientX; start.lastY = e.clientY; start.t = e.timeStamp;
    wake();
  });
  const release = (e) => {
    if (!start || !e.isPrimary) return;
    const tap = !start.moved && e.type === 'pointerup', idle = e.timeStamp - start.t > 80;
    start = null; dragging = false;
    if (idle || calm.matches || e.type === 'pointercancel') speed = 0;
    speed = Math.max(-9, Math.min(9, speed));
    if (tap) {
      const r = canvas.getBoundingClientRect(), g = pick(e.clientX - r.left, e.clientY - r.top);
      onPick(g && !(g in REST) ? g : null);
    }
    wake();
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => { setup(); wake(); });
  new ResizeObserver(wake).observe(canvas);
  document.addEventListener('visibilitychange', () => { last = 0; if (!document.hidden) wake(); });

  setup(); paint(); shown.set(want);
  return {
    canvas,
    /** levels: { Brust: 0…1, … } */
    setLevels(l) { levels = l; paint(); },
    select(g, { turn: move = true } = {}) { selected = g; paint(); if (g && move) turn(VIEW[g] ?? 0); },
    turn, wake, pick,
  };
}
