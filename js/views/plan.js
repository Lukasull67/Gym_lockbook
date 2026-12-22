// Plan mode: prepare a workout (exercises, sets, target weight/reps) for
// today or a later day, then start it with one tap. Purely optional –
// quick-starting a split day or a free workout works as before.

import { S, exById, isBodyweight, activeSplit, planById, savePlan, deletePlan, setsOfWorkout } from '../store.js';
import * as A from '../analytics.js';
import { baseline } from '../recommend.js';
import { warmupFor, warmupText, scaleWarmup, groupAt, link, leave } from '../training.js';
import { isLight, lightSets } from '../deload.js';
import { esc, icon, uid, num, dayKey, daysBetween, fmtDate } from '../util.js';
import { openSheet, updateSheet, closeSheet, confirmSheet, toast, sheet } from '../ui.js';
import { ACT, INPUT, CHANGE, route, render, go, exMeta, pickExercise, setLabel, supersetRows } from '../core.js';
import { startPlan } from './workout.js';

const kgStr = (n) => (n == null ? '' : String(n).replace('.', ','));
const parseDay = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return dayKey(d); };

export function planDayLabel(key) {
  const d = daysBetween(new Date(), parseDay(key));
  if (d < 0) return `Verpasst · ${fmtDate(parseDay(key))}`;
  if (d === 0) return 'Heute';
  if (d === 1) return 'Morgen';
  return fmtDate(parseDay(key), { weekday: 'short', day: 'numeric', month: 'short' });
}

// ---------- building plan exercises ----------
/** light: targets for a light week; halve: also cut the working sets. */
function planExercise(exerciseId, fallbackCount = 3, types = null, { light = false, halve = light, ss = null } = {}) {
  const last = A.lastFullSession(exerciseId), ex = exById(exerciseId);
  let t = types || (last ? last.sets.map((s) => s.type) : Array.from({ length: fallbackCount }, () => 'normal'));
  if (halve) t = lightSets(t.map((type) => ({ type }))).map((s) => s.type);
  const working = t.filter((x) => x !== 'warmup').length;
  const bl = baseline(exerciseId, { count: working, light });
  const warm = last ? scaleWarmup(ex, last.sets.filter((s) => s.type === 'warmup'), last.sets.find(A.isWorking)?.weight, bl?.targets[0]?.w) : [];
  let k = 0, n = 0;
  const sets = t.map((type) => {
    const s = { key: uid(), type, weight: '', reps: '' };
    if (type === 'warmup') {
      const lw = warm[n++];
      if (lw) { s.weight = kgStr(lw.w); s.reps = String(lw.r); }
      return s;
    }
    const tg = bl?.targets[k++];
    if (tg) { s.weight = kgStr(tg.w); s.reps = String(tg.r); }
    return s;
  });
  return { key: uid(), exerciseId, sets, ss };
}

/** Day of the active split that should come after everything already planned. */
function suggestedDay(split) {
  if (!split) return null;
  const planned = S.plans.filter((p) => p.splitId === split.id && split.days.some((d) => d.id === p.dayId));
  if (!planned.length) return A.nextDay(split);
  const lastId = planned[planned.length - 1].dayId;
  const i = split.days.findIndex((d) => d.id === lastId);
  return split.days[(i + 1) % split.days.length];
}

// ---------- home / training tab section ----------
function planCard(p) {
  const sets = p.exercises.reduce((a, e) => a + e.sets.length, 0);
  const today = p.date === dayKey(new Date());
  const missed = p.date < dayKey(new Date());
  return `<div class="plan-card ${today ? 'today' : ''}">
    <a class="row grow" href="#/plan/${p.id}" style="min-width:0">
      <div class="plan-date ${missed ? 'missed' : ''}">${icon('calendar', 16)}</div>
      <div class="grow" style="min-width:0"><div class="li-sub" style="margin:0 0 2px;${today ? 'color:var(--accent-text)' : ''}">${esc(planDayLabel(p.date))}</div>
        <div class="li-title">${esc(p.name)}</div>
        <div class="li-sub">${p.exercises.length} Übungen · ${sets} Sätze</div></div>
    </a>
    <button class="btn ${today ? 'primary' : ''} sm" data-act="plan-start" data-id="${p.id}">${icon('play', 14)} Start</button>
  </div>`;
}

export function plannedSection() {
  const activePlan = S.meta.activeWorkout?.planId;
  const plans = S.plans.filter((p) => p.id !== activePlan);
  return `<div class="section-title">Geplant<button data-act="plan-new">${icon('plus', 16)} Planen</button></div>
    ${plans.length ? `<div class="stack">${plans.map(planCard).join('')}</div>`
      : `<button class="card link row" data-act="plan-new">
          <span class="icon-btn filled">${icon('calendar', 20, 'accent')}</span>
          <div class="grow"><div style="font-weight:600">Training planen</div>
          <div class="small muted">Übungen, Sätze und Ziele vorab festlegen – für heute oder später.</div></div>
          ${icon('chevR', 18, 'chev')}</button>`}`;
}

// ---------- create sheet ----------
function newPlanHtml(c) {
  const split = activeSplit();
  const sug = suggestedDay(split);
  const days = split ? [...split.days].sort((a, b) => (a.id === sug?.id ? -1 : b.id === sug?.id ? 1 : 0)) : [];
  const recent = [...S.workouts].reverse().slice(0, 5);
  const chips = [[0, 'Heute'], [1, 'Morgen'], [2, 'Übermorgen']];
  return `<h2>Training planen</h2><p class="sub">Wähle den Tag und eine Vorlage. Danach kannst du alles anpassen.</p>
    <div class="field"><label>Datum</label>
      <div class="chips mb8">${chips.map(([n, l]) => `<button class="chip ${c.date === addDays(n) ? 'on' : ''}" data-act="plan-date-chip" data-v="${addDays(n)}">${l}</button>`).join('')}</div>
      <input class="input" type="date" data-input="plan-new-date" value="${c.date}" min="${dayKey(new Date())}">
    </div>
    ${days.length ? `<div class="section-title">Aus deinem Split · ${esc(split.name)}</div>
      <div class="list">${days.map((d) => `<button class="li" data-act="plan-create" data-src="day" data-id="${d.id}">
        <div class="grow"><div class="li-title">${esc(d.name)}${d.id === sug?.id ? ' <span class="badge" style="margin-left:var(--sp-2)">Nächster</span>' : ''}</div>
        <div class="li-sub">${d.items.length} Übungen</div></div>${icon('chevR', 18, 'chev')}</button>`).join('')}</div>` : ''}
    ${recent.length ? `<div class="section-title">Training wiederholen</div>
      <div class="list">${recent.map((w) => `<button class="li" data-act="plan-create" data-src="workout" data-id="${w.id}">
        <div class="grow"><div class="li-title">${esc(w.dayName || 'Training')}</div><div class="li-sub">${fmtDate(w.date, { weekday: 'short', day: 'numeric', month: 'short' })}</div></div>
        ${icon('chevR', 18, 'chev')}</button>`).join('')}</div>` : ''}
    <button class="btn block mt16" data-act="plan-create" data-src="empty">${icon('plus', 18)} Leer starten</button>`;
}

ACT['plan-new'] = () => {
  const c = { date: dayKey(new Date()) };
  openSheet(newPlanHtml(c), c);
};
ACT['plan-date-chip'] = (d) => { const c = sheet(); c.date = d.v; updateSheet(newPlanHtml(c)); };
INPUT['plan-new-date'] = (v) => { if (v) sheet().date = v; };

/** Plan for a split day that is still open (not being trained right now), if any. */
export function openPlanForDay(dayId) {
  const active = S.meta.activeWorkout?.planId;
  return S.plans.find((p) => p.dayId === dayId && p.id !== active) || null;
}

ACT['plan-create'] = async (d) => {
  const c = sheet();
  await createPlan(d.src, d.id, c.date);
  closeSheet();
};

// "Planen" on the next-training card: open the existing plan or create one for today.
ACT['plan-day'] = async (d) => {
  const existing = openPlanForDay(d.day);
  if (existing) { go(`#/plan/${existing.id}`); return; }
  await createPlan('day', d.day, dayKey(new Date()));
};

async function createPlan(src, id, date) {
  const split = activeSplit();
  const d = { src, id }, light = isLight(parseDay(date));
  let name = 'Training', splitId = null, dayId = null, exercises = [];
  if (d.src === 'day') {
    const day = split.days.find((x) => x.id === d.id);
    name = day.name; splitId = split.id; dayId = day.id;
    exercises = day.items.filter((i) => exById(i.exerciseId)).map((i) => planExercise(i.exerciseId, i.targetSets, null, { light, ss: i.ss }));
  } else if (d.src === 'workout') {
    const w = S.workouts.find((x) => x.id === d.id);
    name = w.dayName || 'Training'; splitId = w.splitId; dayId = w.dayId;
    const blocks = [];
    setsOfWorkout(w.id).forEach((s) => {
      const b = blocks[blocks.length - 1];
      if (b && b.exerciseId === s.exerciseId) b.types.push(s.type); else blocks.push({ exerciseId: s.exerciseId, types: [s.type], ss: s.ss });
    });
    exercises = blocks.filter((b) => exById(b.exerciseId)).map((b) => planExercise(b.exerciseId, b.types.length, b.types, { light: light, halve: light && !w.deload, ss: b.ss }));
  }
  const plan = { id: uid(), date, name, splitId, dayId, note: '', light, exercises, createdAt: new Date().toISOString() };
  await savePlan(plan);
  go(`#/plan/${plan.id}`);
}

// ---------- plan editor ----------
function planExCard(p, pe, idx) {
  const ex = exById(pe.exerciseId);
  if (!ex) return '';
  const bw = isBodyweight(ex);
  const last = A.lastSession(ex.id);
  const bl = baseline(ex.id, { count: pe.sets.filter((s) => s.type !== 'warmup').length, light: !!p.light });
  let n = 0;
  const [a, b] = groupAt(p.exercises, idx);
  return `<section class="ex-card ${b > a ? `ss ${idx > a ? 'ss-join' : ''} ${idx < b ? 'ss-more' : ''}` : ''}">
    ${b > a ? `<div class="ss-label">${icon('link', 16)}<span>Supersatz ${idx - a + 1} von ${b - a + 1}</span></div>` : ''}
    <div class="ex-head">
      <div class="grow"><div class="ex-name">${esc(ex.name)}</div><div class="ex-meta">${idx + 1} / ${p.exercises.length} · ${esc(exMeta(ex))}</div></div>
      <button class="icon-btn" data-act="plan-ex-menu" data-ex="${pe.key}" aria-label="Optionen">${icon('more', 22)}</button>
    </div>
    <div class="last">${last
      ? `<span>Letztes Mal:</span> <b>${last.sets.filter(A.isWorking).map((s) => setLabel(s, ex)).join(' · ')}</b>`
      : 'Noch nie trainiert – trag deine Ziele selbst ein.'}</div>
    ${bl ? `<div class="rec">${icon('bolt', 16)}<div class="grow"><b>Empfehlung</b> ${esc(bl.reason)}</div></div>` : ''}
    <div class="set-grid plan head"><span>Satz</span><span>Ziel ${bw ? '+kg' : 'kg'}</span><span>Ziel Wdh.</span><span></span></div>
    ${pe.sets.map((s) => {
      const tag = s.type === 'warmup' ? 'W' : s.type === 'drop' ? 'D' : ++n;
      return `<div class="set-row"><div class="set-grid plan">
        <button class="set-tag ${s.type}" data-act="plan-set-type" data-ex="${pe.key}" data-set="${s.key}" aria-label="Satztyp">${tag}</button>
        <input class="set-in" inputmode="decimal" data-input="plan-w" data-ex="${pe.key}" data-set="${s.key}" value="${esc(s.weight)}" placeholder="${bw ? '0' : '–'}" aria-label="Zielgewicht">
        <input class="set-in" inputmode="numeric" pattern="[0-9]*" data-input="plan-r" data-ex="${pe.key}" data-set="${s.key}" value="${esc(s.reps)}" placeholder="–" aria-label="Ziel-Wiederholungen">
        <button class="icon-btn" data-act="plan-set-del" data-ex="${pe.key}" data-set="${s.key}" aria-label="Satz entfernen">${icon('x', 18)}</button>
      </div></div>`;
    }).join('')}
    <div class="ex-foot"><button data-act="plan-set-add" data-ex="${pe.key}">${icon('plus', 18)} Satz</button></div>
  </section>`;
}

function viewPlan(id) {
  const p = planById(id);
  if (!p) return `<a class="back" href="#/home">${icon('chevL', 20)} Heute</a><div class="empty">Plan nicht gefunden.</div>`;
  const sets = p.exercises.reduce((a, e) => a + e.sets.length, 0);
  return `<a class="back" href="#/home">${icon('chevL', 20)} Heute</a>
    <header class="page-head"><div class="grow"><p class="eyebrow">Plan · ${esc(planDayLabel(p.date))}</p><h1>${esc(p.name)}</h1></div>${p.light ? `<span class="badge">${icon('leaf', 14)} Leichte Woche</span>` : ''}</header>
    <div class="grid2 mb16">
      <div class="field"><label>Name</label><input class="input" data-change="plan-name" data-id="${p.id}" value="${esc(p.name)}"></div>
      <div class="field"><label>Datum</label><input class="input" type="date" data-change="plan-date" data-id="${p.id}" value="${p.date}"></div>
    </div>
    <p class="small muted mb16">${p.exercises.length} Übungen · ${sets} Sätze. Die Ziele sind vorgeschlagen – ändere sie, wie du willst. Im Training passt die App die Sätze nach deinem ersten Satz automatisch an.</p>
    ${p.exercises.map((pe, i) => planExCard(p, pe, i)).join('')}
    <button class="btn block" data-act="plan-ex-add" data-id="${p.id}">${icon('plus', 18)} Übung hinzufügen</button>
    <div class="field mt24"><label>Notiz</label>
      <textarea class="input" data-input="plan-note" data-id="${p.id}" placeholder="Fokus heute: …">${esc(p.note || '')}</textarea></div>
    <div class="grid2 mt24">
      <button class="btn" data-act="plan-save" data-id="${p.id}">${icon('check', 18)} Speichern</button>
      <button class="btn primary" data-act="plan-start" data-id="${p.id}">${icon('play', 18)} Starten</button>
    </div>
    <p class="small faint center mt8">Änderungen werden automatisch gespeichert. Starte den Plan später über „Heute“.</p>
    <div class="grid2 mt12">
      <button class="btn" data-act="plan-refresh" data-id="${p.id}">${icon('refresh', 18)} Ziele neu</button>
      <button class="btn danger" data-act="plan-delete" data-id="${p.id}">${icon('trash', 18)} Löschen</button>
    </div>`;
}

// ---------- editor actions ----------
const curPlan = () => planById((location.hash.match(/^#\/plan\/(.+)$/) || [])[1]);
const findPE = (key) => curPlan()?.exercises.find((e) => e.key === key);
let saveTimer, pending = null;
const savePlanSoon = (p) => {
  clearTimeout(saveTimer); pending = p;
  saveTimer = setTimeout(() => { pending = null; savePlan(p); }, 300);
};
/** Write a pending change right away (save button, start, app going to background). */
const flushPlan = async () => {
  clearTimeout(saveTimer);
  if (pending) { const p = pending; pending = null; await savePlan(p); }
};
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushPlan(); });
window.addEventListener('pagehide', flushPlan);

ACT['plan-save'] = async (d) => {
  await flushPlan();
  await savePlan(planById(d.id));
  go('#/home', () => toast('Plan gespeichert'));
};

INPUT['plan-w'] = (v, d) => { const s = findPE(d.ex)?.sets.find((x) => x.key === d.set); if (s) { s.weight = v; savePlanSoon(curPlan()); } };
INPUT['plan-r'] = (v, d) => { const s = findPE(d.ex)?.sets.find((x) => x.key === d.set); if (s) { s.reps = v.replace(/[^0-9]/g, ''); savePlanSoon(curPlan()); } };
INPUT['plan-note'] = (v, d) => { const p = planById(d.id); p.note = v; savePlanSoon(p); };
CHANGE['plan-name'] = async (v, d) => { const p = planById(d.id); p.name = v.trim() || p.name; await savePlan(p); render(); };
CHANGE['plan-date'] = async (v, d) => { if (!v) return; const p = planById(d.id); p.date = v; await savePlan(p); render(); };

ACT['plan-set-type'] = async (d) => {
  const s = findPE(d.ex).sets.find((x) => x.key === d.set);
  s.type = { normal: 'warmup', warmup: 'drop', drop: 'normal' }[s.type];
  await savePlan(curPlan()); render();
};
ACT['plan-set-del'] = async (d) => {
  const pe = findPE(d.ex); pe.sets = pe.sets.filter((x) => x.key !== d.set);
  await savePlan(curPlan()); render();
};
ACT['plan-set-add'] = async (d) => {
  const pe = findPE(d.ex);
  const prev = [...pe.sets].reverse().find((x) => x.type !== 'warmup');
  pe.sets.push({ key: uid(), type: 'normal', weight: prev?.weight || '', reps: prev?.reps || '' });
  await savePlan(curPlan()); render();
};
ACT['plan-ex-add'] = (d) => pickExercise('Übung hinzufügen', async (exId) => {
  const p = planById(d.id); p.exercises.push(planExercise(exId, 3, null, { light: !!p.light })); await savePlan(p); render();
  setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 50);
});
const planWarmup = (pe) => (pe.sets.some((s) => s.type === 'warmup') ? [] : warmupFor(exById(pe.exerciseId), num(pe.sets.find((s) => s.type !== 'warmup')?.weight)));
ACT['plan-warmup'] = async (d) => {
  const pe = findPE(d.ex);
  pe.sets.unshift(...planWarmup(pe).map((s) => ({ key: uid(), type: 'warmup', weight: kgStr(s.w), reps: String(s.r) })));
  closeSheet(); await savePlan(curPlan()); render();
};
ACT['plan-ex-link'] = async (d) => {
  const list = curPlan().exercises, i = list.findIndex((e) => e.key === d.ex), dir = +d.dir;
  if (dir) link(list, dir < 0 ? i - 1 : i); else leave(list, i);
  closeSheet(); await savePlan(curPlan()); render();
};
ACT['plan-ex-menu'] = (d) => {
  const pe = findPE(d.ex); const ex = exById(pe.exerciseId), list = curPlan().exercises, warm = planWarmup(pe);
  openSheet(`<h2>${esc(ex.name)}</h2><p class="sub">${esc(exMeta(ex))}</p>
    <div class="list">
      ${warm.length ? `<button class="li" data-act="plan-warmup" data-ex="${pe.key}">${icon('flame', 20, 'faint')}<div class="grow"><div class="li-title">Aufwärmsätze hinzufügen</div><div class="li-sub">${warmupText(warm)}</div></div></button>` : ''}
      ${supersetRows(list, list.indexOf(pe), 'plan-ex-link')}
      <button class="li" data-act="plan-ex-move" data-ex="${pe.key}" data-dir="-1">${icon('up', 20, 'faint')}<div class="grow li-title">Nach oben</div></button>
      <button class="li" data-act="plan-ex-move" data-ex="${pe.key}" data-dir="1">${icon('down', 20, 'faint')}<div class="grow li-title">Nach unten</div></button>
      <button class="li" data-act="plan-ex-swap" data-ex="${pe.key}">${icon('swap', 20, 'faint')}<div class="grow li-title">Übung tauschen</div></button>
      <button class="li" data-act="plan-ex-remove" data-ex="${pe.key}">${icon('trash', 20, 'danger')}<div class="grow li-title danger">Aus Plan entfernen</div></button>
    </div>`);
};
ACT['plan-ex-move'] = async (d) => {
  const p = curPlan(); const list = p.exercises; const i = list.findIndex((e) => e.key === d.ex); const j = i + +d.dir;
  closeSheet();
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]]; await savePlan(p); render();
};
ACT['plan-ex-swap'] = (d) => pickExercise('Übung tauschen', async (exId) => {
  const p = curPlan(); const i = p.exercises.findIndex((e) => e.key === d.ex);
  p.exercises[i] = planExercise(exId, p.exercises[i].sets.length, null, { light: !!p.light, ss: p.exercises[i].ss });
  await savePlan(p); render();
});
ACT['plan-ex-remove'] = async (d) => {
  const p = curPlan(); p.exercises = p.exercises.filter((e) => e.key !== d.ex);
  closeSheet(); await savePlan(p); render();
};
ACT['plan-refresh'] = async (d) => {
  const ok = await confirmSheet({ title: 'Ziele neu berechnen?', text: 'Alle Zielgewichte und -Wiederholungen werden aus deinen letzten Trainings neu vorgeschlagen. Deine Übungsauswahl bleibt.', ok: 'Neu berechnen' });
  if (!ok) return;
  const p = planById(d.id);
  const light = isLight(parseDay(p.date)), halve = light && !p.light;
  p.light = light;
  p.exercises = p.exercises.map((pe) => ({ ...planExercise(pe.exerciseId, pe.sets.length, pe.sets.map((s) => s.type), { light, halve, ss: pe.ss }), key: pe.key }));
  await savePlan(p); toast('Ziele aktualisiert'); render();
};
ACT['plan-delete'] = async (d) => {
  const ok = await confirmSheet({ title: 'Plan löschen?', text: 'Nur der Plan wird gelöscht, nicht dein Verlauf.', ok: 'Löschen', danger: true });
  if (!ok) return;
  await deletePlan(d.id); toast('Plan gelöscht'); go('#/home');
};
ACT['plan-start'] = async (d) => {
  await flushPlan();
  const p = planById(d.id);
  if (p) await savePlan(p);
  await startPlan(d.id);
};

route(/^#\/plan\/(.+)$/, viewPlan);
