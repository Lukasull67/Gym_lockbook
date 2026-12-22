// UI primitives: bottom sheet, confirm, toast, charts.

import { esc, icon, fmt, fmtDate } from './util.js';

// ---------- accessibility ----------
/**
 * Expose visual state to assistive tech: pressed chips/segments/effort/set checks,
 * switches, and the current tab. Runs after every render and sheet update.
 */
export function a11y(root = document) {
  root.querySelectorAll('button.chip, .seg button, button.rir').forEach((b) => b.setAttribute('aria-pressed', b.classList.contains('on')));
  root.querySelectorAll('.set-check').forEach((b) => b.setAttribute('aria-pressed', !!b.closest('.set-row.done')));
  root.querySelectorAll('.toggle').forEach((b) => { b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', b.classList.contains('on')); });
  root.querySelectorAll('.tab').forEach((t) => (t.classList.contains('on') ? t.setAttribute('aria-current', 'page') : t.removeAttribute('aria-current')));
}

// ---------- sheet ----------
let sheetCtx = null;
let sheetReturnFocus = null;
export const sheet = () => sheetCtx;

function labelSheet(el) {
  const h = el.querySelector('h2');
  if (h) { h.id = 'sheet-title'; el.setAttribute('aria-labelledby', 'sheet-title'); } else el.removeAttribute('aria-labelledby');
  a11y(el);
}

const focusables = (el) => [...el.querySelectorAll('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
  .filter((x) => !x.disabled && x.offsetParent !== null);

document.addEventListener('keydown', (e) => {
  if (!sheetCtx) return;
  const el = sheetCtx.root.querySelector('.sheet');
  if (e.key === 'Escape') { e.preventDefault(); sheetCtx.root.querySelector('.sheet-backdrop').click(); return; }
  if (e.key !== 'Tab') return;
  const f = focusables(el);
  if (!f.length) { e.preventDefault(); el.focus(); return; }
  const first = f[0], last = f[f.length - 1];
  if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});

/**
 * Open a bottom sheet. `ctx` is an object that sheet actions can use
 * (e.g. callbacks). Returns the sheet element.
 */
export function openSheet(html, ctx = {}) {
  closeSheet();
  if (!sheetReturnFocus) sheetReturnFocus = document.activeElement;
  const root = document.createElement('div');
  root.className = 'sheet-root';
  root.innerHTML = `<div class="sheet-backdrop" data-act="sheet-close" aria-hidden="true"></div>
    <div class="sheet" role="dialog" aria-modal="true" tabindex="-1"><div class="grab" aria-hidden="true"></div>${html}</div>`;
  document.body.appendChild(root);
  sheetCtx = { ...ctx, root };
  document.body.style.overflow = 'hidden';
  const el = root.querySelector('.sheet');
  labelSheet(el);
  el.focus({ preventScroll: true });
  return el;
}

export function updateSheet(html) {
  const el = sheetCtx?.root.querySelector('.sheet');
  if (el) { el.innerHTML = `<div class="grab" aria-hidden="true"></div>${html}`; labelSheet(el); }
  return el;
}

export function closeSheet() {
  if (!sheetCtx) return;
  sheetCtx.root.remove();
  sheetCtx = null;
  document.body.style.overflow = '';
  const back = sheetReturnFocus;
  sheetReturnFocus = null;
  // return focus to what opened the sheet (if it survived a re-render)
  setTimeout(() => { if (!sheetCtx && back?.isConnected) back.focus({ preventScroll: true }); }, 0);
}

export function confirmSheet({ title, text = '', ok = 'OK', danger = false }) {
  return new Promise((resolve) => {
    openSheet(`<h2>${esc(title)}</h2>${text ? `<p class="sub">${esc(text)}</p>` : '<div class="mb16"></div>'}
      <div class="stack">
        <button class="btn block ${danger ? 'danger' : 'primary'}" data-act="sheet-ok">${esc(ok)}</button>
        <button class="btn block ghost" data-act="sheet-close">Abbrechen</button>
      </div>`, { resolve, onClose: () => resolve(false) });
  });
}

// ---------- toast ----------
let toastTimer;
export function toast(text, { pr = false, ms = 2600 } = {}) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  el.className = `toast${pr ? ' pr' : ''}`;
  el.innerHTML = `${pr ? icon('trophy', 20) : icon('check', 20, 'accent')}<span>${esc(text)}</span>`;
  requestAnimationFrame(() => el.classList.add('show'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

// ---------- files ----------
/** Opens the share sheet, or downloads where there is none. Returns false when the user cancels. */
export async function shareOrDownload(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const file = new File([blob], filename, { type: mime });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  return true;
}

// ---------- charts ----------
/** Line chart for [{date, y}] (oldest first). */
/** byTime: x follows the calendar; latest: label the last value instead of the best one. */
export function lineChart(points, { unit = '', height = 190, digits = 1, byTime = false, latest: markLast = false } = {}) {
  if (points.length === 0) {
    return `<div class="empty small">Noch keine Daten für diese Kennzahl.</div>`;
  }
  const W = 340, H = height, padL = 6, padR = 6, padT = 26, padB = 24;
  const ys = points.map((p) => p.y);
  let min = Math.min(...ys), max = Math.max(...ys);
  if (min === max) { min -= Math.max(1, min * 0.1); max += Math.max(1, max * 0.1); }
  const span = max - min;
  min -= span * 0.12; max += span * 0.12;
  // sessions are spaced evenly (like a training log), other values by calendar time
  const t0 = +new Date(points[0].date), t1 = +new Date(points[points.length - 1].date);
  const tx = (i) => (points.length === 1 ? W / 2 : padL + (byTime && t1 > t0 ? (new Date(points[i].date) - t0) / (t1 - t0) : i / (points.length - 1)) * (W - padL - padR));
  const ty = (y) => padT + (1 - (y - min) / (max - min)) * (H - padT - padB);
  const pts = points.map((p, i) => [tx(i), ty(p.y)]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const area = `${line} L${pts[pts.length - 1][0].toFixed(1)},${H - padB} L${pts[0][0].toFixed(1)},${H - padB} Z`;
  const grid = [0.25, 0.5, 0.75].map((f) => {
    const y = padT + f * (H - padT - padB);
    return `<line class="grid" x1="0" x2="${W}" y1="${y}" y2="${y}" stroke-dasharray="3 5"/>`;
  }).join('');
  const last = pts.length - 1;
  const best = markLast ? last : points.reduce((b, p, i) => (p.y >= points[b].y ? i : b), 0);
  const xLabels = points.length > 1
    ? `<text class="axis" x="${padL}" y="${H - 6}">${fmtDate(points[0].date)}</text>
       <text class="axis" x="${W - padR}" y="${H - 6}" text-anchor="end">${fmtDate(points[last].date)}</text>`
    : `<text class="axis" x="${W / 2}" y="${H - 6}" text-anchor="middle">${fmtDate(points[0].date)}</text>`;
  const bx = Math.min(Math.max(pts[best][0], 28), W - 28);
  const first = points[0], latest = points[last];
  const summary = `Verlauf: ${points.length} ${points.length === 1 ? 'Eintrag' : 'Einträge'}, von ${fmt(first.y, digits)} (${fmtDate(first.date)}) bis ${fmt(latest.y, digits)}${unit ? ' ' + unit : ''} (${fmtDate(latest.date)})${markLast ? '' : `, Bestwert ${fmt(points[best].y, digits)}${unit ? ' ' + unit : ''}`}`;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(summary)}">
    <defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" class="stop-a"/><stop offset="1" class="stop-b"/>
    </linearGradient></defs>
    ${grid}
    <line class="grid" x1="0" x2="${W}" y1="${H - padB}" y2="${H - padB}"/>
    ${points.length > 1 ? `<path d="${area}" fill="url(#ga)"/>` : ''}
    <path class="line" d="${line}" fill="none" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
    ${pts.map((p, i) => (pts.length > 40 && i !== last ? '' : `<circle class="${i === last ? 'pt' : 'pt hollow'}" cx="${p[0]}" cy="${p[1]}" r="${i === last ? 5 : 3}" stroke-width="2"/>`)).join('')}
    <text class="lbl" x="${bx}" y="${pts[best][1] - 11}" text-anchor="middle">${fmt(points[best].y, digits)}${unit ? ' ' + unit : ''}</text>
    ${xLabels}
  </svg>`;
}

/** Tiny sparkline for lists. */
export function sparkline(values) {
  if (values.length < 2) return '';
  const W = 64, H = 28;
  const min = Math.min(...values), max = Math.max(...values);
  const r = max - min || 1;
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${((i / (values.length - 1)) * (W - 4) + 2).toFixed(1)},${(H - 3 - ((v - min) / r) * (H - 6)).toFixed(1)}`).join(' ');
  const up = values[values.length - 1] >= values[0];
  return `<svg class="spark ${up ? 'up' : ''}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${d}" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
