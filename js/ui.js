// UI primitives: bottom sheet, confirm, toast, charts.

import { esc, icon, fmt, fmtDate } from './util.js';

// ---------- sheet ----------
let sheetCtx = null;
export const sheet = () => sheetCtx;

/**
 * Open a bottom sheet. `ctx` is an object that sheet actions can use
 * (e.g. callbacks). Returns the sheet element.
 */
export function openSheet(html, ctx = {}) {
  closeSheet();
  const root = document.createElement('div');
  root.className = 'sheet-root';
  root.innerHTML = `<div class="sheet-backdrop" data-act="sheet-close"></div>
    <div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  document.body.appendChild(root);
  sheetCtx = { ...ctx, root };
  document.body.style.overflow = 'hidden';
  return root.querySelector('.sheet');
}

export function updateSheet(html) {
  const el = sheetCtx?.root.querySelector('.sheet');
  if (el) el.innerHTML = `<div class="grab"></div>${html}`;
  return el;
}

export function closeSheet() {
  if (!sheetCtx) return;
  sheetCtx.root.remove();
  sheetCtx = null;
  document.body.style.overflow = '';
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
    document.body.appendChild(el);
  }
  el.className = `toast${pr ? ' pr' : ''}`;
  el.innerHTML = `${pr ? icon('trophy', 20) : icon('check', 20, 'accent')}<span>${esc(text)}</span>`;
  requestAnimationFrame(() => el.classList.add('show'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

// ---------- charts ----------
/** Line chart for [{date, y}] (oldest first). */
export function lineChart(points, { unit = '', height = 190 } = {}) {
  if (points.length === 0) {
    return `<div class="empty small">Noch keine Daten für diese Kennzahl.</div>`;
  }
  const W = 340, H = height, padL = 6, padR = 6, padT = 26, padB = 24;
  const ys = points.map((p) => p.y);
  let min = Math.min(...ys), max = Math.max(...ys);
  if (min === max) { min -= Math.max(1, min * 0.1); max += Math.max(1, max * 0.1); }
  const span = max - min;
  min -= span * 0.12; max += span * 0.12;
  // sessions are spaced evenly (like a training log), not by calendar time
  const tx = (i) => (points.length === 1 ? W / 2 : padL + (i / (points.length - 1)) * (W - padL - padR));
  const ty = (y) => padT + (1 - (y - min) / (max - min)) * (H - padT - padB);
  const pts = points.map((p, i) => [tx(i), ty(p.y)]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const area = `${line} L${pts[pts.length - 1][0].toFixed(1)},${H - padB} L${pts[0][0].toFixed(1)},${H - padB} Z`;
  const grid = [0.25, 0.5, 0.75].map((f) => {
    const y = padT + f * (H - padT - padB);
    return `<line class="grid" x1="0" x2="${W}" y1="${y}" y2="${y}" stroke-dasharray="3 5"/>`;
  }).join('');
  const best = points.reduce((b, p, i) => (p.y >= points[b].y ? i : b), 0);
  const last = pts.length - 1;
  const xLabels = points.length > 1
    ? `<text class="axis" x="${padL}" y="${H - 6}">${fmtDate(points[0].date)}</text>
       <text class="axis" x="${W - padR}" y="${H - 6}" text-anchor="end">${fmtDate(points[last].date)}</text>`
    : `<text class="axis" x="${W / 2}" y="${H - 6}" text-anchor="middle">${fmtDate(points[0].date)}</text>`;
  const bx = Math.min(Math.max(pts[best][0], 24), W - 24);
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Verlauf">
    <defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#d4ff3a" stop-opacity=".28"/><stop offset="1" stop-color="#d4ff3a" stop-opacity="0"/>
    </linearGradient></defs>
    ${grid}
    <line class="grid" x1="0" x2="${W}" y1="${H - padB}" y2="${H - padB}"/>
    ${points.length > 1 ? `<path d="${area}" fill="url(#ga)"/>` : ''}
    <path d="${line}" fill="none" stroke="#d4ff3a" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
    ${pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="${i === last ? 5 : 3}" fill="${i === last ? '#d4ff3a' : '#09090b'}" stroke="#d4ff3a" stroke-width="2"/>`).join('')}
    <text class="lbl" x="${bx}" y="${pts[best][1] - 11}" text-anchor="middle">${fmt(points[best].y, 1)}${unit ? ' ' + unit : ''}</text>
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
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${d}" fill="none" stroke="${up ? '#d4ff3a' : '#6b6b76'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
