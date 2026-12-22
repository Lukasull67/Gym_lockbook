// Progress › Muskeln: the 3D figure, what was trained in the last 7 days, details per muscle.

import * as A from '../analytics.js';
import { esc, icon, fmt, relDay } from '../util.js';
import { ACT, afterRender, ui } from '../core.js';
import { sheet } from '../ui.js';

const FULL = 10;             // sets per week at which a muscle lights up fully
let body = null, loading = null, failed = false;

/** The muscle figure, built once and shared by the tab and the review of a workout. */
export const bodyFigure = () => (loading ||= import('../body3d.js')
  .then((m) => m.createBody({ onPick: (g) => { if (document.getElementById('muscle-info') && !sheet()) choose(g, { turn: false }); } }))
  .catch((err) => { loading = null; throw err; }));

const setsText = (n) => `${fmt(n, 1)} ${n === 1 ? 'Satz' : 'Sätze'}`;

export function musclesTab() {
  const stats = A.muscleStats(7);
  if (!stats.some((m) => m.name === ui.muscle)) ui.muscle = null;
  return `<div class="stage ${failed ? 'off' : ''}" id="stage">
      <p class="stage-note muted small" id="stage-note">${failed ? 'Die 3D-Figur kann hier nicht angezeigt werden. Alle Werte stehen in der Liste.' : 'Figur wird geladen …'}</p>
    </div>
    <div class="stage-turn ${failed ? 'hidden' : ''}">
      <button class="btn sm" data-act="body-turn" data-v="0">Vorne</button>
      <div class="legend small muted" role="img" aria-label="Farbskala: grau bedeutet kein Satz, hellblau bedeutet ${FULL} Sätze oder mehr in 7 Tagen"><span>0</span><i></i><span>${FULL}+ Sätze</span></div>
      <button class="btn sm" data-act="body-turn" data-v="180">Hinten</button>
    </div>
    <div id="muscle-info" aria-live="polite">${infoCard(stats)}</div>
    <div class="section-title">Letzte 7 Tage</div>
    <div class="list" id="muscle-list">${listRows(stats)}</div>
    <p class="small faint mt12">Hauptmuskel zählt 1, Hilfsmuskeln 0,5 Sätze. Etwa ${FULL} Sätze pro Woche gelten als guter Richtwert für Muskelaufbau.</p>
    <p class="small faint">3D-Modell: <a class="credit" href="https://www.z-anatomy.com" target="_blank" rel="noopener">Z-Anatomy</a> und BodyParts3D © The Database Center for Life Science, <a class="credit" href="https://creativecommons.org/licenses/by-sa/4.0/deed.de" target="_blank" rel="noopener">CC BY-SA 4.0</a>, vereinfacht.</p>`;
}

function infoCard(stats) {
  const m = stats.find((x) => x.name === ui.muscle);
  if (!m) {
    const none = stats.filter((x) => !x.sets).map((x) => x.name);
    const text = none.length === stats.length ? 'In den letzten 7 Tagen hast du noch nichts trainiert.'
      : none.length ? `Noch ohne Satz: ${none.join(', ')}.` : 'Du hast alle Muskelgruppen trainiert.';
    return `<div class="card tight"><div class="li-title">Tippe auf einen Muskel</div><div class="li-sub wrap">${esc(text)}</div></div>`;
  }
  return `<div class="card">
      <div class="row between"><h2 class="muscle-name">${esc(m.name)}</h2>
        <button class="icon-btn" data-act="muscle" data-v="" aria-label="Auswahl aufheben">${icon('x', 20)}</button></div>
      <div class="muted small">${m.sets ? `${setsText(m.sets)} in 7 Tagen` : 'Kein Satz in 7 Tagen'}${m.last ? ` · zuletzt ${relDay(m.last)}` : ' · noch nie trainiert'}</div>
      ${m.exercises.map(({ ex, sets }) => `<a class="kv" href="#/progress/${ex.id}"><span>${esc(ex.name)}</span><span class="muted num">${setsText(sets)}</span></a>`).join('')}
    </div>`;
}

const listRows = (stats) => [...stats].sort((a, b) => b.sets - a.sets).map((m) => `
  <button class="li muscle-row ${m.name === ui.muscle ? 'on' : ''}" data-act="muscle" data-v="${esc(m.name)}" data-list="1" aria-pressed="${m.name === ui.muscle}">
    <span class="muscle-label">${esc(m.name)}</span>
    <span class="track"><span class="fill" style="width:${Math.min(1, m.sets / FULL) * 100}%"></span></span>
    <span class="num ${m.sets ? '' : 'faint'}">${fmt(m.sets, 1)}</span></button>`).join('');

function choose(name, { turn = true } = {}) {
  ui.muscle = name && name !== ui.muscle ? name : null;
  const stats = A.muscleStats(7);
  document.getElementById('muscle-info').innerHTML = infoCard(stats);
  document.getElementById('muscle-list').innerHTML = listRows(stats);
  describe(stats);
  body?.select(ui.muscle, { turn });
}
ACT.muscle = (d) => {
  choose(d.v || null);
  if (d.list && ui.muscle) document.getElementById('stage').scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
};
ACT['body-turn'] = (d) => body?.turn((Number(d.v) * Math.PI) / 180);

function describe(stats) {
  const done = stats.filter((m) => m.sets).map((m) => `${m.name} ${setsText(m.sets)}`);
  body?.canvas.setAttribute('aria-label', `3D-Muskelfigur. ${done.length ? done.join(', ') : 'Keine Sätze in den letzten 7 Tagen'}. ${ui.muscle ? `Ausgewählt: ${ui.muscle}.` : ''}`);
}

// The figure is built once and moved into every newly rendered view.
afterRender(async () => {
  if (!document.getElementById('stage') || failed) return;
  if (!body) {
    try {
      body = await bodyFigure();
    } catch (err) {
      console.warn('3D', err);
      failed = !/geladen|fetch|import|load/i.test(err.message);   // offline: try again next time
      const note = document.getElementById('stage-note');
      if (failed) { document.getElementById('stage')?.classList.add('off'); document.querySelector('.stage-turn')?.classList.add('hidden'); }
      if (note) note.textContent = 'Die 3D-Figur kann gerade nicht angezeigt werden. Alle Werte stehen in der Liste.';
      return;
    }
  }
  const stage = document.getElementById('stage');
  if (!stage) return;
  document.getElementById('stage-note').classList.add('hidden');
  if (body.canvas.parentNode !== stage) stage.prepend(body.canvas);
  const stats = A.muscleStats(7);
  body.setLevels(Object.fromEntries(stats.map((m) => [m.name, Math.min(1, m.sets / FULL)])));
  body.select(ui.muscle, { turn: false });
  describe(stats);
  body.wake();
});
