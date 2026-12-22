// Sheets with 3D: how an exercise is done, which plates go on the bar; the golden bar for records.

import { exById } from '../store.js';
import { esc, icon, fmtKg } from '../util.js';
import { openSheet, sheet, a11y } from '../ui.js';
import { ACT } from '../core.js';
import { moveFor } from '../3d/moves.js';
import { loadable, barOf, setBar, platesFor, BARS } from '../plates.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
let gpu = null;
const has3d = () => (gpu ??= !!document.createElement('canvas').getContext('webgl2'));
const once = (make) => { let p = null; return () => (p ||= make().catch((err) => { p = null; throw err; })); };
const figure = once(() => import('../figure.js').then((m) => m.createFigure()));
const bar = once(() => import('../iron.js').then((m) => m.createBar()));
const trophy = once(() => import('../iron.js').then((m) => m.createTrophy()));

export const hasDemo = (ex) => !!moveFor(ex);

/** Puts a 3D canvas into the open sheet and returns it; the note stays when it cannot be shown (→ null). */
export async function mount(make, then) {
  const ctx = sheet(), note = ctx.root.querySelector('.stage-note');
  try {
    if (!has3d()) throw new Error('WebGL2 fehlt');
    const it = await make();
    if (sheet() !== ctx) return null;                          // closed while loading
    then(it);                                                  // first: a failure keeps the note
    ctx.root.querySelector('.stage').prepend(it.canvas);
    note.classList.add('hidden');
    it.wake();
    return it;
  } catch (err) {
    console.warn('3D', err);
    ctx.root.querySelector('.stage')?.classList.add('off');
    ctx.root.querySelector('.demo-play')?.classList.add('hidden');
    if (note) note.textContent = 'Die 3D-Ansicht ist gerade nicht verfügbar.';
    return null;
  }
}

// ---------- how it is done ----------
const playLabel = (on) => `${icon(on ? 'pause' : 'play', 20)}<span>${on ? 'Pause' : 'Abspielen'}</span>`;
ACT.demo = (d) => {
  const ex = exById(d.id), move = moveFor(ex);
  if (!move) return;
  const [main, ...help] = ex.muscles;
  openSheet(`<h2>${esc(ex.name)}</h2>
    <p class="sub">${main ? `Trainiert ${esc(main)}${help.length ? `, unterstützt von ${esc(help.join(' und '))}` : ''}.` : ''}</p>
    <div class="stage demo-stage"><p class="stage-note muted small">Figur wird geladen …</p></div>
    <button class="btn block demo-play" data-act="demo-play">${playLabel(!calm.matches)}</button>
    <div class="rec demo-cue">${icon('bolt', 16)}<div class="grow"><b>Technik</b> ${esc(move.cue)}</div></div>`);
  mount(figure, (f) => f.show(ex));
};
ACT['demo-play'] = async (d, el) => { const f = await figure(); el.innerHTML = playLabel(f.play()); };

// ---------- plates ----------
const sideText = (side) => side.map((p) => fmtKg(p)).join(' + ');
/** One line for the exercise card, e.g. "20 + 5 kg pro Seite". */
export function plateLine(ex, total) {
  const kind = loadable(ex);
  if (!kind) return null;
  if (total == null) return 'Scheiben berechnen';
  const p = platesFor(total, barOf(ex), kind.one);
  if (p.light) return `${fmtKg(total)} kg ist leichter als die Stange`;
  return p.side.length ? `${sideText(p.side)} kg ${kind.one ? 'auflegen' : 'pro Seite'}` : 'Nur die Stange';
}

function plateInfo(c) {
  const p = platesFor(c.total, barOf(c.ex), c.one), n = new Map();
  p.side.forEach((x) => n.set(x, (n.get(x) || 0) + 1));
  const text = p.light ? `Die Stange allein wiegt schon ${fmtKg(barOf(c.ex))} kg.`
    : !p.exact ? `Genau ${fmtKg(c.total)} kg geht mit üblichen Scheiben nicht. Aufgelegt sind ${fmtKg(p.total)} kg.`
    : c.one ? 'Alle Scheiben kommen auf ein Ende.' : 'Pro Seite, die andere Seite genauso.';
  return `<div class="plate-row">${n.size ? [...n].map(([kg, k]) => `<span class="plate p${String(kg).replace('.', '_')}"><i></i>${k} × ${fmtKg(kg)} kg</span>`).join('') : '<span class="muted">Keine Scheiben</span>'}</div><p class="small muted plate-text">${esc(text)}</p>`;
}
function refreshPlates() {
  const c = sheet(), $ = (s) => c.root.querySelector(s), p = platesFor(c.total, barOf(c.ex), c.one);
  $('#plate-total').textContent = `${fmtKg(c.total)} kg`;
  $('#plate-info').innerHTML = plateInfo(c);
  c.root.querySelectorAll('[data-act="plate-bar"]').forEach((b) => b.classList.toggle('on', +b.dataset.v === barOf(c.ex)));
  a11y(c.root);
  if (c.bar) { c.bar.load(p.side, c.one); c.bar.canvas.setAttribute('aria-label', `Stange mit ${p.side.length ? `${sideText(p.side)} kg ${c.one ? 'auf einem Ende' : 'pro Seite'}` : 'keinen Scheiben'}`); }
}
/** Sheet with the loaded bar. onClose is called after the bar weight was changed. */
export function platesSheet(ex, total, onBar) {
  const kind = loadable(ex);
  openSheet(`<h2>Scheiben</h2><p class="sub">${esc(ex.name)}</p>
    <div class="stage bar-stage"><p class="stage-note muted small">Hantel wird geladen …</p></div>
    <div class="row between plate-step">
      <button class="icon-btn filled" data-act="plate-step" data-v="-1" aria-label="2,5 kg weniger">${icon('minus', 22)}</button>
      <div class="stat-value" id="plate-total" aria-live="polite"></div>
      <button class="icon-btn filled" data-act="plate-step" data-v="1" aria-label="2,5 kg mehr">${icon('plus', 22)}</button></div>
    <div id="plate-info" aria-live="polite"></div>
    <div class="field mt16"><label>Gewicht der Stange</label><div class="chips">${BARS.map((b) => `<button class="chip" data-act="plate-bar" data-v="${b}">${b ? `${b} kg` : 'Zählt nicht mit'}</button>`).join('')}</div></div>`,
  { ex, total: total ?? (barOf(ex) || 20), one: kind.one, onBar });
  refreshPlates();
  mount(bar, (b) => { sheet().bar = b; b.load([]); refreshPlates(); });
}
ACT['plate-step'] = (d) => { const c = sheet(); c.total = Math.max(0, Math.round((c.total + d.v * 2.5) * 100) / 100); refreshPlates(); };
ACT['plate-bar'] = async (d) => { const c = sheet(); await setBar(c.ex, +d.v); if (sheet() === c) refreshPlates(); c.onBar?.(); };

// ---------- new record ----------
/** Golden bar over the page for a moment; the page stays usable. */
export async function celebrate(ex) {
  if (calm.matches || !has3d()) return;
  try {
    const t = await trophy();
    document.querySelector('.trophy')?.remove();
    const el = document.createElement('div');
    el.className = 'trophy'; el.setAttribute('aria-hidden', 'true'); el.append(t.canvas);
    document.body.append(el);
    const end = () => { el.classList.add('out'); setTimeout(() => el.remove(), 400); };
    t.show(ex?.equipment === 'Langhantel' ? 'barbell' : 'dumbbell', end);
    setTimeout(() => el.isConnected && !el.classList.contains('out') && end(), 4000);   // also ends when drawing is paused
  } catch (err) { console.warn('3D', err); }
}
