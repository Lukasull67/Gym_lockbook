// Review of a finished workout: figure with the trained muscles, records, comparison, picture to share.

import { workoutById } from '../store.js';
import * as A from '../analytics.js';
import { esc, icon, iconPath, fmt, fmtKg, fmtInt, fmtDateLong, fmtDuration, dayKey } from '../util.js';
import { openSheet, sheet, toast, shareOrDownload } from '../ui.js';
import { ACT, setLabel } from '../core.js';
import { mount } from './demo.js';
import { bodyFigure } from './muscles.js';

const FULL = 4;                                               // sets in one workout at which a muscle lights up fully
const levelsOf = (r) => Object.fromEntries(Object.entries(r.muscles).map(([m, n]) => [m, Math.min(1, 0.25 + (0.75 * n) / FULL)]));
const topMuscles = (r) => Object.entries(r.muscles).sort((a, b) => b[1] - a[1]).map(([m]) => m);
const signed = (n, unit) => `${n > 0 ? '+' : '−'}${fmtKg(Math.abs(n))} ${unit}`;

/** "+2,5 kg", "+1 Wdh.", "gleich" – today's best set against last time's. */
function change({ now, then }) {
  if (!now) return '';
  if (!then) return 'neu';
  const kg = Math.round(((now.weight || 0) - (then.weight || 0)) * 100) / 100, reps = now.reps - then.reps;
  return [kg && signed(kg, 'kg'), reps && signed(reps, 'Wdh.')].filter(Boolean).join(', ') || 'gleich';
}
const better = ({ now, then }) => !!now && !!then && ((A.e1rm(now.weight, now.reps) || 0) - (A.e1rm(then.weight, then.reps) || 0) || now.reps - then.reps) > 0;

/** Opens the review. fresh: right after the workout. */
export async function recapSheet(w, fresh = false) {
  const r = A.recap(w), prs = r.exercises.filter((e) => e.pr);
  const vol = r.before?.volume ? Math.round((r.volume / r.before.volume - 1) * 100) : null;
  const tile = (label, value, sub = '') => `<div class="stat"><div class="stat-label">${label}</div><div class="stat-value">${value}</div>${sub ? `<div class="stat-sub">${sub}</div>` : ''}</div>`;
  openSheet(`<div class="center">${fresh ? `<div class="badge">${icon('check', 14)} Gespeichert</div>` : ''}
      <h2 class="recap-title">${w.deload ? 'Gut erholt' : prs.length ? 'Neue Bestleistung' : 'Starkes Training'}</h2>
      <p class="sub">${esc(w.dayName || 'Training')} · ${fmtDateLong(w.date)}</p></div>
    <div class="stage recap-stage"><p class="stage-note muted small">Figur wird geladen …</p></div>
    ${prs.length ? `<div class="recap-prs">${prs.map((e) => `<div class="row">${icon('trophy', 22, 'gold')}<div class="grow"><div class="li-title">${esc(e.ex.name)}</div><div class="small muted">${esc(e.pr.label)}</div></div><b class="num gold">${setLabel(e.pr.set, e.ex)}</b></div>`).join('')}</div>` : ''}
    <div class="grid2">
      ${tile('Dauer', fmtDuration(w.durationMin))}
      ${tile('Sätze', r.sets, r.before ? `letztes Mal ${r.before.sets}` : '')}
    </div>
    <div class="mt12">${tile('Volumen', `${fmtInt(r.volume)}<small>kg</small>`, w.deload ? 'Leichte Woche, bewusst weniger' : vol == null ? '' : vol ? `${vol > 0 ? '+' : '−'}${Math.abs(vol)} % gegenüber dem letzten ${esc(r.prev.dayName || 'Training')}` : 'genauso viel wie letztes Mal')}</div>
    <div class="section-title">Bester Satz</div>
    <div class="list">${r.exercises.map((e) => `<div class="li"><div class="grow"><div class="li-title">${esc(e.ex.name)}</div>
      ${w.deload ? '' : `<div class="li-sub ${better(e) ? 'recap-up' : ''}">${change(e)}</div>`}</div><span class="num">${e.now ? setLabel(e.now, e.ex) : '–'}</span></div>`).join('')}</div>
    <div class="stack mt16"><button class="btn primary block" data-act="recap-share">${icon('share', 18)} Bild teilen</button>
      <button class="btn block ghost" data-act="sheet-close">Fertig</button></div>`);
  const ctx = sheet(), top = topMuscles(r);
  const body = await mount(bodyFigure, (b) => {
    b.setLevels(levelsOf(r)); b.select(null); b.face(top[0]);
    b.canvas.setAttribute('aria-label', `3D-Figur mit den trainierten Muskeln: ${top.join(', ')}`);
  });
  if (sheet() !== ctx) return;
  // made ahead: iOS only opens the share sheet directly after a tap
  ctx.file = `training-${dayKey(w.date)}.png`;
  ctx.image = new Promise((ok) => setTimeout(ok, 60)).then(() => picture(r, body));
  ctx.image.then(() => { ctx.ready = true; }, (err) => console.warn('Bild', err));
}
ACT.recap = (d) => recapSheet(workoutById(d.id));
ACT['recap-share'] = async () => {
  const ctx = sheet();
  if (!ctx.image) { toast('Das Bild ist gleich fertig'); return; }
  const waited = !ctx.ready, blob = await ctx.image;
  if (waited) { toast('Das Bild ist fertig. Tippe noch mal auf „Bild teilen“'); return; }
  await shareOrDownload(ctx.file, blob, 'image/png');
};

// ---------- the picture ----------
const W = 1080, H = 1350, PAD = 72;
const FONT = '-apple-system, BlinkMacSystemFont, system-ui, sans-serif';

/** Draws the review as a PNG, 4:5 like a post. */
async function picture(r, body) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), css = getComputedStyle(document.documentElement), color = (n) => css.getPropertyValue(n).trim();
  const text = (s, x, y, { size = 34, weight = 400, fill = '--text', align = 'left', max = W - 2 * PAD } = {}) => {
    g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = color(fill); g.textAlign = align;
    let t = String(s);
    if (g.measureText(t).width > max) { while (t.length > 1 && g.measureText(`${t}…`).width > max) t = t.slice(0, -1); t = `${t.trimEnd()}…`; }
    g.fillText(t, x, y);
    return g.measureText(t).width;
  };
  const glass = (x, y, w, h) => {
    g.beginPath(); g.roundRect(x, y, w, h, 40);
    g.fillStyle = 'rgba(255, 255, 255, 0.085)'; g.fill(); g.strokeStyle = 'rgba(255, 255, 255, 0.16)'; g.lineWidth = 2; g.stroke();
  };

  const bg = g.createLinearGradient(W * 0.2, 0, W * 0.6, H);
  [[0, '#15233a'], [0.42, '#0c1420'], [0.72, '#0d1a1f'], [1, '#163236']].forEach(([at, col]) => bg.addColorStop(at, col));
  g.fillStyle = bg; g.fillRect(0, 0, W, H);

  text(fmtDateLong(r.w.date), PAD, 112, { fill: '--text-2' });
  text(r.w.dayName || 'Training', PAD, 196, { size: 80, weight: 700 });

  if (body) {
    const glow = g.createRadialGradient(W / 2, 540, 40, W / 2, 540, 460);
    glow.addColorStop(0, 'rgba(159, 208, 255, 0.17)'); glow.addColorStop(1, 'rgba(159, 208, 255, 0)');
    g.fillStyle = glow; g.fillRect(0, 0, W, H);
    [0.35, Math.PI + 0.35].forEach((yaw, i) => g.drawImage(body.still(440, 640, yaw, levelsOf(r)), 90 + i * 460, 228));
  } else {
    r.exercises.slice(0, 9).forEach((e, i) => {
      text(e.ex.name, PAD, 300 + i * 64, { size: 36, max: 620 });
      if (e.now) text(setLabel(e.now, e.ex), W - PAD, 300 + i * 64, { size: 36, weight: 600, align: 'right', max: 300 });
    });
  }

  const tiles = [['Dauer', fmtDuration(r.w.durationMin)], ['Sätze', r.sets], ['Volumen', r.volume >= 1000 ? `${fmt(r.volume / 1000, 1)} t` : `${fmtInt(r.volume)} kg`]], tw = (W - 2 * PAD - 48) / 3;
  tiles.forEach(([label, value], i) => {
    const x = PAD + i * (tw + 24);
    glass(x, 890, tw, 148);
    text(label, x + 32, 944, { size: 30, fill: '--text-2', max: tw - 64 });
    text(value, x + 32, 1004, { size: 48, weight: 700, max: tw - 56 });
  });

  const prs = r.exercises.filter((e) => e.pr), rows = prs.slice(0, prs.length > 2 ? 1 : 2);
  glass(PAD, 1062, W - 2 * PAD, 178);
  if (prs.length) {
    const lines = [...rows.map((e) => [e.ex.name, setLabel(e.pr.set, e.ex)]), ...(prs.length > 2 ? [[`und ${prs.length - 1} weitere Rekorde`, '']] : [])];
    lines.forEach(([name, value], i) => {
      const y = lines.length === 1 ? 1164 : 1130 + i * 68;
      g.save(); g.translate(PAD + 32, y - 38); g.scale(2, 2); g.strokeStyle = color('--gold'); g.lineWidth = 2; g.lineCap = g.lineJoin = 'round'; g.stroke(new Path2D(iconPath('trophy'))); g.restore();
      text(name, PAD + 100, y, { size: 36, weight: 600, max: value ? 500 : 780 });
      if (value) text(value, W - PAD - 32, y, { size: 36, weight: 700, fill: '--gold', align: 'right', max: 290 });
    });
  } else {
    text('Trainiert', PAD + 32, 1128, { size: 30, fill: '--text-2' });
    text(topMuscles(r).slice(0, 4).join(', '), PAD + 32, 1188, { size: 40, weight: 600, max: W - 2 * PAD - 64 });
  }

  text('Gym Logbook', PAD, 1302, { size: 30, weight: 600, fill: '--accent-text' });
  if (body) text('3D-Modell: Z-Anatomy, BodyParts3D © DBCLS, CC BY-SA 4.0', W - PAD, 1301, { size: 21, fill: '--text-3', align: 'right', max: 640 });
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Kein Bild'))), 'image/png'));
}
