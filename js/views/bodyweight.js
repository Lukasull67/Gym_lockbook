// Bodyweight: log, curve, and strength relative to it.

import { S, exById, addBodyweight, deleteBodyweight, isBodyweight } from '../store.js';
import * as A from '../analytics.js';
import { esc, icon, num, fmt, fmtKg, fmtDate, dayKey } from '../util.js';
import { lineChart, confirmSheet, toast } from '../ui.js';
import { ACT, route, render, ui } from '../core.js';

const RANGES = { 90: '3 Monate', 365: '1 Jahr', 0: 'Alles' };
const DAY = 86400000;
const kgStr = (n) => String(n).replace('.', ',');
const diff = (n) => (Math.abs(n) < 0.05 ? '±0' : `${n > 0 ? '+' : '−'}${fmt(Math.abs(n), 1)}`);

/** Average of the last 7 days up to `t`; daily ups and downs are mostly water. */
function average(t) {
  const v = S.bodyweight.filter((b) => { const d = +new Date(b.date); return d <= t && d > t - 7 * DAY; });
  return v.length ? v.reduce((a, b) => a + b.kg, 0) / v.length : null;
}

/** Value at a moment, read off the line between two entries; null before the first one. */
function valueAt(t) {
  const i = S.bodyweight.findLastIndex((b) => +new Date(b.date) <= t), a = S.bodyweight[i], b = S.bodyweight[i + 1];
  if (!a) return null;
  if (!b) return a.kg;
  const ta = +new Date(a.date);
  return a.kg + ((b.kg - a.kg) * (t - ta)) / (new Date(b.date) - ta);
}

/** Exercises of the last 90 days with their best relative strength, strongest first. */
function relRows() {
  const since = Date.now() - 90 * DAY, ids = new Set(S.sets.map((s) => s.exerciseId));
  return [...ids].map(exById).filter((ex) => ex && A.hasRel(ex)).map((ex) => {
    const list = A.sessionsFor(ex.id).filter((s) => new Date(s.date) >= since).map((s) => A.relStrength(ex, s.sets, s.date)).filter(Boolean);
    return list.length ? { ex, best: Math.max(...list), gain: list[0] - list[list.length - 1], n: list.length } : null;
  }).filter(Boolean).sort((a, b) => b.best - a.best);
}

function viewBodyweight() {
  const all = S.bodyweight, last = all[all.length - 1], range = ui.bwRange ?? 90;
  const pts = all.filter((b) => !range || Date.now() - new Date(b.date) <= range * DAY).map((b) => ({ date: b.date, y: b.kg }));
  const now = last && average(+new Date(last.date));
  const month = last && valueAt(+new Date(last.date) - 28 * DAY), rel = relRows();
  return `<a class="back" href="#/settings">${icon('chevL', 20)} Mehr</a>
    <header class="page-head"><h1>Körpergewicht</h1></header>
    <div class="card bw-form"><div class="grid2">
        <div class="field"><label for="bw-in">Gewicht (kg)</label><input class="input" id="bw-in" inputmode="decimal" placeholder="${last ? kgStr(last.kg) : '80'}"></div>
        <div class="field"><label for="bw-day">Datum</label><input class="input" id="bw-day" type="date" value="${dayKey(new Date())}" max="${dayKey(new Date())}"></div></div>
      <button class="btn primary block mt12" data-act="bw-save">Eintragen</button></div>
    ${last ? `<div class="grid2 mt12">
      <div class="stat"><div class="stat-label">Schnitt 7 Tage</div><div class="stat-value">${fmt(now, 1)}<small>kg</small></div></div>
      <div class="stat"><div class="stat-label">Seit 4 Wochen</div><div class="stat-value">${month ? `${diff(now - month)}<small>kg</small>` : '–'}</div>${month ? '' : '<div class="stat-sub">Noch zu wenig Daten</div>'}</div></div>
    <div class="section-title">Verlauf</div>
    <div class="seg mb16">${Object.entries(RANGES).sort((a, b) => (+a[0] || 1e9) - (+b[0] || 1e9)).map(([k, l]) => `<button class="${+k === range ? 'on' : ''}" data-act="bw-range" data-v="${k}">${l}</button>`).join('')}</div>
    <div class="card">${pts.length ? lineChart(pts, { unit: 'kg', byTime: true, latest: true }) : '<div class="empty small">In diesem Zeitraum hast du nichts eingetragen.</div>'}</div>
    <div class="section-title">Kraft im Verhältnis</div>
    ${rel.length ? `<div class="list">${rel.slice(0, ui.relAll ? undefined : 6).map(({ ex, best, gain, n }) => `<a class="li" href="#/progress/${ex.id}" data-act="bw-rel" data-id="${ex.id}">
        <div class="grow"><div class="li-title">${esc(ex.name)}</div>${n > 1 ? `<div class="li-sub ${gain > 0.005 ? 'recap-up' : ''}">${Math.abs(gain) < 0.005 ? 'unverändert' : `${gain > 0 ? '+' : '−'}${fmt(Math.abs(gain), 2)} in 3 Monaten`}</div>` : ''}</div>
        <b class="num">${fmt(best, 2)} ×</b>${icon('chevR', 18, 'chev')}</a>`).join('')}</div>
      ${rel.length > 6 && !ui.relAll ? `<button class="btn block ghost mt12" data-act="bw-rel-all">Alle ${rel.length} Übungen</button>` : ''}
      <p class="small faint mt8">Geschätzte Maximalkraft geteilt durch dein Körpergewicht, bester Wert der letzten 3 Monate. ${rel.some((r) => isBodyweight(r.ex)) ? 'Bei Klimmzügen und Dips zählt dein Körper als Gewicht mit. ' : ''}Kurzhanteln fehlen, weil ihr Gewicht pro Hand gilt.</p>`
      : '<div class="card muted small">Erscheint, sobald du in den letzten 3 Monaten trainiert hast.</div>'}
    <div class="section-title">Einträge</div>
    <div class="list">${[...all].reverse().slice(0, ui.bwAll ? undefined : 7).map((b) => `<div class="li"><div class="grow">${fmtDate(b.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</div><b class="num">${fmtKg(b.kg)} kg</b>
      <button class="icon-btn" data-act="bw-del" data-id="${b.id}" aria-label="Eintrag vom ${fmtDate(b.date)} löschen">${icon('trash', 18)}</button></div>`).join('')}</div>
    ${all.length > 7 && !ui.bwAll ? `<button class="btn block ghost mt12" data-act="bw-all">Alle ${all.length} anzeigen</button>` : ''}`
      : '<p class="small muted mt12">Trag dein Gewicht ein, am besten morgens und immer ähnlich. Dann siehst du hier deine Kurve und wie stark du im Verhältnis dazu bist.</p>'}`;
}

ACT['bw-save'] = async () => {
  const v = num(document.getElementById('bw-in').value), day = document.getElementById('bw-day').value;
  if (v == null || v < 20 || v > 400) { toast('Gib ein gültiges Gewicht ein'); return; }
  if (!day || day > dayKey(new Date())) { toast('Wähle ein Datum bis heute'); return; }
  await addBodyweight(v, day); render(); toast('Körpergewicht gespeichert');
};
ACT['bw-range'] = (d) => { ui.bwRange = +d.v; render(); };
ACT['bw-rel-all'] = () => { ui.relAll = true; render(); };
ACT['bw-all'] = () => { ui.bwAll = true; render(); };
ACT['bw-rel'] = (d) => { ui.metric[d.id] = 'rel'; location.hash = `#/progress/${d.id}`; };
ACT['bw-del'] = async (d) => {
  const b = S.bodyweight.find((x) => x.id === d.id);
  if (!await confirmSheet({ title: 'Eintrag löschen?', text: `${fmtKg(b.kg)} kg vom ${fmtDate(b.date)}`, ok: 'Löschen', danger: true })) return;
  await deleteBodyweight(d.id); render(); toast('Eintrag gelöscht');
};

route(/^#\/bodyweight$/, viewBodyweight);
