// Progress: overview analytics, per-exercise charts and records. Also history.

import { S, exById, isBodyweight, workoutById, setsOfWorkout, deleteWorkout } from '../store.js';
import * as A from '../analytics.js';
import { esc, icon, fmt, fmtKg, fmtInt, relDay, fmtDate, fmtDateLong, fmtMonth, fmtDuration } from '../util.js';
import { lineChart, sparkline, confirmSheet, toast } from '../ui.js';
import { ACT, INPUT, route, render, go, ui, setLabel, exMeta, editExerciseSheet, rirTag } from '../core.js';
import { baseline } from '../recommend.js';
import { inSuperset } from '../training.js';
import { workoutListItem, editWorkout } from './workout.js';
import { musclesTab } from './muscles.js';
import { hasDemo } from './demo.js';
import { isLight } from '../deload.js';
import './recap.js';
import './bodyweight.js';

// ======================= PROGRESS =======================
function trainedExercises() {
  const last = new Map();
  for (const s of S.sets) {
    const w = workoutById(s.workoutId);
    if (w && (!last.has(s.exerciseId) || w.date > last.get(s.exerciseId))) last.set(s.exerciseId, w.date);
  }
  return [...last.entries()]
    .map(([id, date]) => ({ ex: exById(id), date }))
    .filter((x) => x.ex)
    .sort((a, b) => b.date.localeCompare(a.date));
}

function exercisesTab() {
  const q = ui.progressQuery.trim().toLowerCase();
  const list = trainedExercises().filter(({ ex }) => !q || ex.name.toLowerCase().includes(q) || ex.muscles.some((m) => m.toLowerCase().includes(q)));
  return `<div class="search mb16">${icon('search', 18)}<input class="input" data-input="progress-q" value="${esc(ui.progressQuery)}" placeholder="Übung suchen"></div>
    ${list.length ? `<div class="list">${list.map(({ ex, date }) => {
      const metric = A.defaultMetric(ex);
      const pts = A.series(ex.id, metric);
      const rec = A.records(ex.id);
      const best = isBodyweight(ex)
        ? `${rec.maxReps?.value ?? '–'} Wdh. max.`
        : `Best ${fmtKg(rec.maxWeight?.value)} kg × ${rec.maxWeight?.reps ?? '–'}`;
      return `<a class="li" href="#/progress/${ex.id}">
        <div class="grow"><div class="li-title">${esc(ex.name)}</div><div class="li-sub">${best} · ${relDay(date)}</div></div>
        ${sparkline(pts.map((p) => p.y))}${icon('chevR', 18, 'chev')}</a>`;
    }).join('')}</div>` : '<div class="empty">Noch keine passenden Übungen trainiert.</div>'}`;
}

function overviewTab() {
  const weeks = A.workoutsPerWeek(12);
  const maxW = Math.max(3, ...weeks.map((w) => w.count));
  const prs = A.prTimeline().slice(0, 8);
  const total = S.workouts.length;
  const totalVol = S.sets.filter(A.isWorking).reduce((a, s) => a + (s.weight || 0) * (s.reps || 0), 0);
  return `
    <div class="grid2">
      <div class="stat"><div class="stat-label">Trainings gesamt</div><div class="stat-value">${total}</div></div>
      <div class="stat"><div class="stat-label">Volumen gesamt</div><div class="stat-value">${fmt(totalVol / 1000, 1)}<small>t</small></div></div>
    </div>
    <div class="section-title">Trainings pro Woche</div>
    <div class="card"><div class="bars">${weeks.map((w, i) => `
      <div class="b"><span class="bl num">${w.count || ''}</span>
        <div class="bar ${i === weeks.length - 1 ? 'on' : ''}" style="height:${(w.count / maxW) * 80}%"></div>
        <span class="bl">${i % 3 === 2 || i === weeks.length - 1 ? fmtDate(w.start, { day: 'numeric', month: 'numeric' }) : ''}</span></div>`).join('')}
    </div></div>
    <div class="list mt12"><a class="li" href="#/bodyweight"><span class="icon-btn filled">${icon('scale', 20, 'accent')}</span>
      <div class="grow"><div class="li-title">Körpergewicht</div><div class="li-sub">${S.bodyweight.length ? 'Kurve und Kraft im Verhältnis' : 'Noch nicht eingetragen'}</div></div>${icon('chevR', 18, 'chev')}</a></div>
    <div class="section-title">Neueste Rekorde</div>
    ${prs.length ? `<div class="list">${prs.map((p) => {
      const ex = exById(p.exerciseId);
      return `<a class="li" href="#/progress/${p.exerciseId}"><span class="icon-btn filled">${icon('trophy', 20, 'gold')}</span>
        <div class="grow"><div class="li-title">${esc(ex?.name)}</div><div class="li-sub">${setLabel(p, ex)} · ${fmtDate(p.date)}</div></div>${icon('chevR', 18, 'chev')}</a>`;
    }).join('')}</div>` : '<div class="card muted center small">Sobald du dich steigerst, erscheinen hier deine Rekorde.</div>'}`;
}

const PROGRESS_TABS = { exercises: ['Übungen', exercisesTab], muscles: ['Muskeln', musclesTab], overview: ['Überblick', overviewTab] };
function viewProgress() {
  return `<header class="page-head"><h1>Fortschritt</h1></header>
    <div class="seg mb16">${Object.entries(PROGRESS_TABS).map(([k, [label]]) => `
      <button class="${ui.progressTab === k ? 'on' : ''}" data-act="progress-tab" data-v="${k}">${label}</button>`).join('')}
    </div>
    <div id="progress-body">${PROGRESS_TABS[ui.progressTab][1]()}</div>`;
}
ACT['progress-tab'] = (d) => { ui.progressTab = d.v; render(); };
INPUT['progress-q'] = (v) => {
  ui.progressQuery = v;
  const body = document.getElementById('progress-body');
  const tmp = document.createElement('div'); tmp.innerHTML = exercisesTab();
  body.querySelector('.list, .empty')?.replaceWith(tmp.querySelector('.list, .empty'));
};

function viewExercise(id) {
  const ex = exById(id);
  if (!ex) return '<div class="empty">Übung nicht gefunden.</div>';
  const metric = ui.metric[id] || A.defaultMetric(ex);
  const m = A.METRICS[metric];
  const pts = A.series(id, metric);
  const rec = A.records(id);
  const sessions = A.sessionsFor(id);
  const bw = isBodyweight(ex);
  const prDates = new Set(A.prTimeline().filter((p) => p.exerciseId === id).map((p) => p.workoutId));
  const tile = (label, val, sub) => `<div class="stat"><div class="stat-label">${label}</div><div class="stat-value">${val}</div>${sub ? `<div class="small faint mt8">${sub}</div>` : ''}</div>`;
  return `<a class="back" href="#/progress">${icon('chevL', 20)} Fortschritt</a>
    <header class="page-head"><div class="grow"><h1>${esc(ex.name)}</h1><p class="muted" style="margin:var(--sp-2) 0 0">${esc(exMeta(ex))}</p></div>
      <button class="icon-btn filled" data-act="ex-edit" data-id="${ex.id}" aria-label="Bearbeiten">${icon('edit', 20)}</button></header>
    ${hasDemo(ex) ? `<button class="btn block mb16" data-act="demo" data-id="${ex.id}">${icon('figure', 20)} Ausführung ansehen</button>` : ''}
    <div class="seg mb16">${A.metricsFor(ex).map((k) => `<button class="${k === metric ? 'on' : ''}" data-act="metric" data-id="${id}" data-v="${k}">${A.METRICS[k].label}</button>`).join('')}</div>
    <div class="card">${lineChart(pts, { unit: m.unit, digits: m.digits })}${metric === 'rel' ? '<p class="small muted" style="margin:var(--sp-2) 0 0">Geschätzte Maximalkraft geteilt durch dein Körpergewicht.</p>' : ''}</div>
    ${insightCard(ex)}
    <div class="section-title">Rekorde</div>
    <div class="grid2">
      ${bw
        ? tile('Max. Wdh.', rec.maxReps?.value ?? '–', rec.maxReps ? fmtDate(rec.maxReps.date) : '')
          + tile('Max. Zusatzgewicht', rec.maxWeight?.value ? `${fmtKg(rec.maxWeight.value)}<small>kg</small>` : '–', rec.maxWeight?.value ? `× ${rec.maxWeight.reps}` : 'nur Körpergewicht')
        : tile('Max. Gewicht', rec.maxWeight ? `${fmtKg(rec.maxWeight.value)}<small>kg</small>` : '–', rec.maxWeight ? `× ${rec.maxWeight.reps} · ${fmtDate(rec.maxWeight.date)}` : '')
          + tile('Bestes e1RM', rec.bestE1rm ? `${fmt(rec.bestE1rm.value, 1)}<small>kg</small>` : '–', rec.bestE1rm ? `${fmtKg(rec.bestE1rm.weight)} × ${rec.bestE1rm.reps}` : '')}
      ${tile('Max. Volumen', rec.maxVolume ? `${fmtInt(rec.maxVolume.value)}<small>kg</small>` : '–', rec.maxVolume ? fmtDate(rec.maxVolume.date) : '')}
      ${tile('Einheiten', sessions.length, sessions[0] ? `zuletzt ${relDay(sessions[0].date)}` : '')}
    </div>
    ${ex.perSide ? '<p class="small faint mt8">Gewichte pro Hantel/Seite.</p>' : ''}
    <div class="section-title">Verlauf</div>
    ${sessions.length ? `<div class="list">${sessions.map((s) => `
      <a class="li" href="#/history/${s.workout.id}" style="display:block">
        <div class="row between"><div class="li-title">${fmtDate(s.date, { weekday: 'short', day: 'numeric', month: 'short', year: '2-digit' })}</div>
          <div class="small muted">${esc(s.workout.dayName || '')}</div></div>
        <div class="set-line">${s.sets.map((x) => `<span class="set-pill ${x.type === 'warmup' ? 'warmup' : ''}">${setLabel(x, ex)}${rirTag(x)}</span>`).join('')}
          ${prDates.has(s.workout.id) ? `<span class="set-pill pr">${icon('trophy', 12)} </span>` : ''}</div>
      </a>`).join('')}</div>` : '<div class="card muted center">Noch nicht trainiert.</div>'}`;
}
function insightCard(ex) {
  const bl = baseline(ex.id);
  if (!bl) return '';
  const t = bl.targets;
  const sets = t.map((x) => `<span class="set-pill">${x.w ? `${fmtKg(x.w)} × ` : ''}${x.r}</span>`).join('');
  const m = bl.model;
  const row = (k, v) => `<div class="kv"><span class="muted">${k}</span><span>${v}</span></div>`;
  return `<div class="section-title">Nächstes Mal</div>
    <div class="card">
      <div class="set-line" style="margin-top:0">${sets}</div>
      <div class="rec mt12" style="margin-bottom:0">${icon('bolt', 16)}<div class="grow">${esc(bl.reason)}</div></div>
      ${m ? `<div class="mt8">
        ${row('Kraftniveau (inkl. Reserve)', `${fmt(m.strength, 1)} kg`)}
        ${row('Trend pro Einheit', m.trend != null ? `${m.trend >= 0 ? '+' : ''}${fmt(m.trend * 100, 1)} %` : 'ab 4 Einheiten')}
        ${row('Wdh.-Bereich', `${m.cfg.min}–${m.cfg.max}${m.cfg.inferred ? ' (aus Verlauf)' : ''}`)}
        ${row('Datenbasis', `${m.sessions.length} ${m.sessions.length === 1 ? 'Einheit' : 'Einheiten'} · ${m.confidence}`)}
        ${m.plateau ? row('Status', '<span class="gold">Plateau</span>') : m.onBreak ? row('Status', `${m.daysOff} Tage Pause`) : ''}
      </div>${m.plateau && !isLight() ? `<button class="btn block mt8" data-act="deload-open">${icon('leaf', 18)} Leichte Woche</button>` : ''}` : ''}
    </div>`;
}

ACT.metric = (d) => { ui.metric[d.id] = d.v; render(); };
ACT['ex-edit'] = (d) => editExerciseSheet(exById(d.id));

// ======================= HISTORY =======================
function viewHistory() {
  const ws = [...S.workouts].reverse();
  if (!ws.length) return `<header class="page-head"><h1>Verlauf</h1><button class="btn sm" data-act="backfill">${icon('plus', 16)} Nachtragen</button></header><div class="empty">${icon('calendar', 40)}<h3>Noch keine Trainings</h3>Dein erstes Training erscheint hier.</div>`;
  const groups = new Map();
  ws.forEach((w) => { const k = fmtMonth(w.date); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(w); });
  return `<header class="page-head"><div><p class="eyebrow">${ws.length} Trainings</p><h1>Verlauf</h1></div>
      <button class="btn sm" data-act="backfill">${icon('plus', 16)} Nachtragen</button></header>
    ${[...groups.entries()].map(([month, list]) => `<div class="section-title">${esc(month)}<span class="faint" style="text-transform:none;letter-spacing:0">${list.length}×</span></div>
      <div class="list">${list.map(workoutListItem).join('')}</div>`).join('')}`;
}

function viewWorkoutDetail(id) {
  const w = workoutById(id);
  if (!w) return '<a class="back" href="#/history">' + icon('chevL', 20) + ' Verlauf</a><div class="empty">Training nicht gefunden.</div>';
  const sets = setsOfWorkout(id);
  const sum = A.workoutSummary(w);
  const prEx = new Set(A.prTimeline().filter((p) => p.workoutId === id).map((p) => p.exerciseId));
  const blocks = [];
  sets.forEach((s) => {
    const b = blocks[blocks.length - 1];
    if (b && b.exerciseId === s.exerciseId) b.sets.push(s); else blocks.push({ exerciseId: s.exerciseId, ss: s.ss, sets: [s] });
  });
  return `<a class="back" href="#/history">${icon('chevL', 20)} Verlauf</a>
    <header class="page-head"><div><p class="eyebrow">${fmtDateLong(w.date)}</p><h1>${esc(w.dayName || 'Training')}</h1></div></header>
    <div class="chips mb16">
      <span class="chip">${icon('clock', 14, '')} ${fmtDuration(w.durationMin)}</span>
      <span class="chip">${sum.exercises} Übungen</span><span class="chip">${sum.sets} Sätze</span>
      <span class="chip">${fmtInt(sum.volume)} kg</span>
      ${prEx.size ? `<span class="chip" style="color:var(--gold)">${prEx.size} Rekord${prEx.size > 1 ? 'e' : ''}</span>` : ''}
      ${w.deload ? `<span class="chip">${icon('leaf', 14, '')} Leichte Woche</span>` : ''}
    </div>
    ${sum.sets ? `<button class="btn block mb16" data-act="recap" data-id="${id}">${icon('figure', 18)} Rückblick ansehen</button>` : ''}
    ${w.note ? `<div class="card tight muted mb16">${icon('note', 16)} ${esc(w.note)}</div>` : ''}
    <div class="list">${blocks.map((b, i) => {
      const ex = exById(b.exerciseId);
      return `<a class="li" href="#/progress/${b.exerciseId}" style="display:block">
        <div class="row between"><div class="li-title">${esc(ex?.name || 'Gelöschte Übung')}</div>${prEx.has(b.exerciseId) ? icon('trophy', 18, 'gold') : ''}</div>
        ${inSuperset(blocks, i) ? `<div class="item-ss">${icon('link', 14)} Supersatz</div>` : ''}
        <div class="set-line">${b.sets.map((s) => `<span class="set-pill ${s.type === 'warmup' ? 'warmup' : ''}">${s.type === 'warmup' ? 'W ' : s.type === 'drop' ? 'D ' : ''}${setLabel(s, ex)}${rirTag(s)}</span>`).join('')}</div>
      </a>`;
    }).join('')}</div>
    <div class="grid2 mt24">
      <button class="btn" data-act="wo-edit" data-id="${id}">${icon('edit', 18)} Bearbeiten</button>
      <button class="btn danger" data-act="wo-delete" data-id="${id}">${icon('trash', 18)} Löschen</button>
    </div>`;
}
ACT['wo-edit'] = (d) => editWorkout(d.id);
ACT['wo-delete'] = async (d) => {
  const ok = await confirmSheet({ title: 'Training löschen?', text: 'Alle Sätze dieses Trainings werden entfernt. Das lässt sich nicht rückgängig machen.', ok: 'Löschen', danger: true });
  if (!ok) return;
  await deleteWorkout(d.id);
  toast('Training gelöscht');
  go('#/history');
};

route(/^#\/progress$/, viewProgress);
route(/^#\/progress\/(.+)$/, viewExercise);
route(/^#\/history$/, viewHistory);
route(/^#\/history\/(.+)$/, viewWorkoutDetail);
