// Home screen and the live workout logger.

import { S, setMeta, exById, isBodyweight, activeSplit, splitById, saveWorkout, workoutById, setsOfWorkout, planById, deletePlan } from '../store.js';
import { baseline, adjustNext } from '../recommend.js';
import { plannedSection, openPlanForDay } from './plan.js';
import * as A from '../analytics.js';
import { esc, icon, uid, num, fmt, fmtKg, fmtInt, relDay, fmtDateLong, fmtClock, fmtDuration, fmtDate, dayKey } from '../util.js';
import { openSheet, closeSheet, confirmSheet, toast } from '../ui.js';
import { ACT, INPUT, route, render, go, afterRender, setLabel, exMeta, pickExercise } from '../core.js';

const draft = () => S.meta.activeWorkout;
let saveTimer;
const saveDraft = (now = false) => {
  clearTimeout(saveTimer);
  if (now) return setMeta('activeWorkout', draft());
  saveTimer = setTimeout(() => setMeta('activeWorkout', draft()), 300);
};

const blankSet = (type = 'normal') => ({ key: uid(), weight: '', reps: '', type, done: false, pr: null });
const kgStr = (n) => (n == null ? '' : String(n).replace('.', ','));

const planBase = (p) => {
  const w = num(p?.weight), r = num(p?.reps);
  return r != null ? { w, r } : null;
};

/**
 * New exercise block for the running workout. Every working set gets a
 * `base` target: from the plan if there is one, otherwise from the recommender.
 */
export function draftExercise(exerciseId, targetSets = 3, planSets = null) {
  const wid = draft()?.id;
  const last = A.lastSession(exerciseId, wid);
  const sets = planSets
    ? planSets.map((p) => blankSet(p.type || 'normal'))
    : last ? last.sets.map((s) => blankSet(s.type)) : Array.from({ length: targetSets }, () => blankSet());
  const working = sets.filter((s) => s.type !== 'warmup').length;
  const bl = baseline(exerciseId, { count: working, excludeWorkoutId: wid });
  let k = 0;
  sets.forEach((s, i) => {
    const fromPlan = planSets ? planBase(planSets[i]) : null;
    if (s.type === 'warmup') { s.base = fromPlan; return; }
    s.base = fromPlan || bl?.targets[k] || null;
    k++;
  });
  const note = planSets ? 'Ziele aus deinem Plan' : bl?.reason || null;
  return { key: uid(), exerciseId, sets, note, live: null };
}

/** Re-run the in-workout adjustment from the latest finished working set. */
function recompute(de) {
  de.sets.forEach((s) => { delete s.rec; });
  let li = -1;
  de.sets.forEach((s, i) => { if (s.done && s.type !== 'warmup' && s.base) li = i; });
  const remaining = (from) => de.sets.slice(from).some((s) => !s.done && s.type !== 'warmup');
  if (li < 0 || !remaining(li + 1)) { de.live = null; return; }
  const d = de.sets[li];
  const done = { w: num(d.weight), r: num(d.reps) };
  const setNo = de.sets.slice(0, li + 1).filter((x) => x.type !== 'warmup').length;
  let first = null;
  for (let j = li + 1; j < de.sets.length; j++) {
    const s = de.sets[j];
    if (s.done || s.type === 'warmup' || !s.base) continue;
    const rec = adjustNext(de.exerciseId, done, d.base, s.base, setNo);
    if (rec) { s.rec = rec; first ||= rec; }
  }
  de.live = first ? first.reason : `Satz ${setNo} wie geplant – weiter so`;
}

// ======================= HOME =======================
function greeting() {
  const h = new Date().getHours();
  return h < 11 ? 'Guten Morgen' : h < 18 ? 'Hallo' : 'Guten Abend';
}

function heroHtml() {
  const aw = draft();
  if (aw) {
    const done = aw.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0);
    return `<div class="hero">
      <span class="badge"><i class="dot"></i>${aw.mode === 'edit' ? 'Bearbeitung offen' : 'Training läuft'}</span>
      <h2>${esc(aw.dayName)}</h2>
      <div class="muted">${done} Sätze erledigt${aw.mode !== 'edit' ? ` · seit ${fmtDuration((Date.now() - new Date(aw.startedAt)) / 60000)}` : ''}</div>
      <a class="btn primary block mt16" href="#/workout">${icon('play', 18)} Fortsetzen</a>
    </div>`;
  }
  const split = activeSplit();
  const next = A.nextDay(split);
  if (!next) {
    return `<div class="hero"><span class="badge neutral">Kein Split</span><h2>Leg los</h2>
      <div class="muted">Wähle einen Split oder starte ein freies Training.</div>
      <a class="btn primary block mt16" href="#/settings">Split wählen</a></div>`;
  }
  const last = A.lastTrainedDay(next.id);
  const names = next.items.map((i) => exById(i.exerciseId)?.name).filter(Boolean);
  return `<div class="hero">
    <span class="badge">${icon('bolt', 14)} Als Nächstes</span>
    <h2>${esc(next.name)}</h2>
    <div class="muted">${esc(split.name)} · ${names.length} Übungen${last ? ` · zuletzt ${relDay(last)}` : ''}</div>
    <div class="chips">${names.slice(0, 5).map((n) => `<span class="chip">${esc(n)}</span>`).join('')}${names.length > 5 ? `<span class="chip">+${names.length - 5}</span>` : ''}</div>
    <div class="hero-actions">
      ${(() => {
        const plan = openPlanForDay(next.id);
        const due = plan && plan.date <= dayKey(new Date());
        return `${due
          ? `<button class="btn primary" data-act="plan-start" data-id="${plan.id}">${icon('play', 18)} Plan starten</button>`
          : `<button class="btn primary" data-act="start" data-split="${split.id}" data-day="${next.id}">${icon('play', 18)} Training starten</button>`}
        <button class="btn" data-act="plan-day" data-day="${next.id}">${icon(plan ? 'edit' : 'calendar', 18)} ${plan ? 'Plan öffnen' : 'Planen'}</button>`;
      })()}
    </div>
  </div>`;
}

function otherDaysHtml() {
  const split = activeSplit();
  if (!split || draft()) return '';
  const next = A.nextDay(split);
  const others = split.days.filter((d) => d.id !== next?.id);
  return `<div class="section-title">Anderer Tag</div>
    <div class="hscroll">
      ${others.map((d) => {
        const last = A.lastTrainedDay(d.id);
        return `<button class="day-card" data-act="start" data-split="${split.id}" data-day="${d.id}">
          <div class="t">${esc(d.name)}</div><div class="s">${d.items.length} Übungen${last ? ` · ${relDay(last)}` : ''}</div></button>`;
      }).join('')}
      <button class="day-card" data-act="start"><div class="t">Freies Training</div><div class="s">ohne Vorlage</div></button>
    </div>`;
}

export function workoutListItem(w) {
  const sum = A.workoutSummary(w);
  return `<a class="li" href="#/history/${w.id}">
    <div class="icon-btn filled">${icon('dumbbell', 20, 'accent')}</div>
    <div class="grow"><div class="li-title">${esc(w.dayName || 'Training')}</div>
      <div class="li-sub">${fmtDate(w.date, { weekday: 'short', day: 'numeric', month: 'short' })} · ${sum.exercises} Übungen · ${sum.sets} Sätze</div></div>
    ${icon('chevR', 18, 'chev')}</a>`;
}

function viewHome() {
  const wk = A.weekSummary();
  const since30 = Date.now() - 30 * 86400000;
  const prs = A.prTimeline().filter((p) => new Date(p.date) >= since30).length;
  const recent = [...S.workouts].reverse().slice(0, 3);
  const lb = S.meta.lastBackupAt;
  const needBackup = S.workouts.length >= 5 && (!lb || (Date.now() - new Date(lb)) / 86400000 > 14);
  return `
    <header class="page-head"><div><p class="eyebrow">${fmtDateLong(new Date())}</p><h1>${greeting()}</h1></div></header>
    ${heroHtml()}
    ${plannedSection()}
    ${otherDaysHtml()}
    <div class="section-title">Diese Woche</div>
    <div class="grid2">
      <div class="stat"><div class="stat-label">Trainings</div><div class="stat-value">${wk.count}<small>Ø ${fmt(wk.avg, 1)}/Wo.</small></div></div>
      <div class="stat"><div class="stat-label">Arbeitssätze</div><div class="stat-value">${wk.sets}</div></div>
      <div class="stat"><div class="stat-label">Volumen</div><div class="stat-value">${fmtInt(wk.volume)}<small>kg</small></div></div>
      <div class="stat"><div class="stat-label">Rekorde (30 Tage)</div><div class="stat-value ${prs ? 'gold' : ''}">${prs}</div></div>
    </div>
    ${needBackup ? `<button class="card link row mt16" data-act="backup-export">
      <span class="icon-btn filled">${icon('download', 20, 'accent')}</span>
      <div class="grow"><div style="font-weight:600">Backup machen</div><div class="small muted">${lb ? `Letztes Backup ${relDay(lb)}` : 'Noch kein Backup'} – sichere deine Daten in iCloud.</div></div></button>` : ''}
    <div class="section-title">Letzte Trainings ${recent.length ? '<a class="text-btn" href="#/history">Alle</a>' : ''}</div>
    ${recent.length ? `<div class="list">${recent.map(workoutListItem).join('')}</div>`
      : '<div class="card muted center">Noch keine Trainings. Starte dein erstes!</div>'}`;
}

// ======================= START / PICK DAY =======================
function viewStart() {
  const split = activeSplit();
  const next = A.nextDay(split);
  return `
    <header class="page-head"><div><p class="eyebrow">${esc(split?.name || 'Kein Split')}</p><h1>Training</h1></div></header>
    ${split ? `<div class="list">${split.days.map((d) => {
      const last = A.lastTrainedDay(d.id);
      return `<button class="li" data-act="start" data-split="${split.id}" data-day="${d.id}">
        <div class="icon-btn filled">${icon(d.id === next?.id ? 'bolt' : 'dumbbell', 20, d.id === next?.id ? 'accent' : 'faint')}</div>
        <div class="grow"><div class="li-title">${esc(d.name)} ${d.id === next?.id ? '<span class="badge" style="margin-left:6px">Nächster</span>' : ''}</div>
        <div class="li-sub">${d.items.length} Übungen${last ? ` · zuletzt ${relDay(last)}` : ''}</div></div>
        ${icon('play', 18, 'faint')}</button>`;
    }).join('')}</div>` : ''}
    <button class="btn block mt16" data-act="start">${icon('plus', 18)} Freies Training</button>
    ${plannedSection()}
    <p class="small faint center mt16">Du kannst jeden Tag beliebig oft trainieren – der Split schlägt nur die Reihenfolge vor.</p>`;
}

ACT.start = async (d) => {
  if (draft()) { toast('Es läuft bereits ein Training'); go('#/workout'); return; }
  const split = d.split ? splitById(d.split) : null;
  const day = split?.days.find((x) => x.id === d.day);
  const w = {
    id: uid(), mode: 'new', startedAt: new Date().toISOString(),
    splitId: split?.id || null, dayId: day?.id || null, dayName: day?.name || 'Freies Training', note: '', exercises: [],
  };
  S.meta.activeWorkout = w;
  w.exercises = (day?.items || []).filter((i) => exById(i.exerciseId)).map((i) => draftExercise(i.exerciseId, i.targetSets));
  await saveDraft(true);
  go('#/workout');
};

// ======================= LIVE WORKOUT =======================
function placeholders(de, i) {
  const t = de.sets[i].rec || de.sets[i].base;
  if (t) return { w: t.w, r: t.r };
  const last = A.lastSession(de.exerciseId, draft().id);
  const ls = last?.sets || [];
  const lp = ls[i], lpPrev = ls[i - 1];
  let typedPrev = null;
  for (let j = i - 1; j >= 0; j--) { const v = num(de.sets[j].weight); if (v != null) { typedPrev = v; break; } }
  const w = lp && lpPrev && lp.weight !== lpPrev.weight
    ? lp.weight
    : (typedPrev ?? lp?.weight ?? ls[ls.length - 1]?.weight ?? null);
  return { w, r: (lp || ls[ls.length - 1])?.reps ?? null };
}

function tagLabel(de, i) {
  const s = de.sets[i];
  if (s.type === 'warmup') return 'W';
  if (s.type === 'drop') return 'D';
  return de.sets.slice(0, i + 1).filter((x) => x.type === 'normal').length;
}

function exCardHtml(de, idx, total) {
  const ex = exById(de.exerciseId);
  if (!ex) return '';
  const bw = isBodyweight(ex);
  const last = A.lastSession(de.exerciseId, draft().id);
  const lastTxt = last
    ? `<span>${relDay(last.date)}:</span> <b>${last.sets.filter(A.isWorking).map((s) => setLabel(s, ex)).join(' · ')}</b>`
    : 'Erstes Mal – setz die Messlatte.';
  const complete = de.sets.length > 0 && de.sets.every((s) => s.done);
  return `<section class="ex-card ${complete ? 'complete' : ''}" data-card="${de.key}">
    <div class="ex-head">
      <div class="grow"><div class="ex-name">${esc(ex.name)}</div><div class="ex-meta">${idx + 1} / ${total} · ${esc(exMeta(ex))}</div></div>
      <button class="icon-btn" data-act="ex-menu" data-ex="${de.key}" aria-label="Optionen">${icon('more', 22)}</button>
    </div>
    <div class="last">${icon('repeat', 16)}<div class="grow">${lastTxt}</div></div>
    ${de.live || de.note ? `<div class="rec ${de.live ? 'live' : ''}">${icon('bolt', 16)}<div class="grow"><b>${de.live ? 'Anpassung' : 'Empfehlung'}</b> ${esc(de.live || de.note)}</div></div>` : ''}
    <div class="set-grid head"><span>Satz</span><span>${bw ? '+kg' : 'kg'}</span><span>Wdh.</span><span></span></div>
    ${de.sets.map((s, i) => {
      const ph = placeholders(de, i);
      return `<div class="set-row ${s.done ? 'done' : ''}"><div class="set-grid">
        <button class="set-tag ${s.type}" data-act="set-type" data-ex="${de.key}" data-set="${s.key}" aria-label="Satztyp">${tagLabel(de, i)}</button>
        <input class="set-in ${s.rec && !s.done ? 'adj' : ''}" inputmode="decimal" enterkeyhint="next" data-input="set-w" data-ex="${de.key}" data-set="${s.key}" data-i="${i}"
          value="${esc(s.weight)}" placeholder="${ph.w != null ? kgStr(ph.w) : bw ? '0' : '–'}" aria-label="Gewicht">
        <input class="set-in ${s.rec && !s.done ? 'adj' : ''}" inputmode="numeric" pattern="[0-9]*" enterkeyhint="done" data-input="set-r" data-ex="${de.key}" data-set="${s.key}"
          value="${esc(s.reps)}" placeholder="${ph.r ?? '–'}" aria-label="Wiederholungen">
        <button class="set-check" data-act="set-done" data-ex="${de.key}" data-set="${s.key}" aria-label="Satz abhaken">${icon('check', 22)}</button>
        ${s.pr ? `<div class="set-pr">${icon('trophy', 14)} ${esc(s.pr)}</div>` : ''}
      </div></div>`;
    }).join('')}
    <div class="ex-foot">
      <button data-act="set-add" data-ex="${de.key}">${icon('plus', 18)} Satz</button>
      ${de.sets.length ? `<button class="sub" data-act="set-remove" data-ex="${de.key}">${icon('minus', 18)} Letzten entfernen</button>` : ''}
    </div>
  </section>`;
}

function viewWorkout() {
  const w = draft();
  if (!w) return viewStart();
  const doneSets = w.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0);
  const allSets = w.exercises.reduce((a, e) => a + e.sets.length, 0);
  return `
    <div class="wo-bar"><div class="row between">
      <div class="grow"><h1>${esc(w.dayName)}</h1>
        <div class="wo-timer">${w.mode === 'edit' ? `${icon('edit', 14)} ${fmtDate(w.startedAt, { day: 'numeric', month: 'long' })}` : `${icon('clock', 14)} <span id="wo-clock">${fmtClock(Date.now() - new Date(w.startedAt))}</span>`}
          <span class="faint">· ${doneSets}/${allSets} Sätze</span></div></div>
      <button class="btn primary sm" data-act="wo-finish">${w.mode === 'edit' ? 'Speichern' : 'Fertig'}</button>
    </div></div>
    ${w.exercises.map((de, i) => exCardHtml(de, i, w.exercises.length)).join('')}
    <button class="btn block" data-act="ex-add">${icon('plus', 18)} Übung hinzufügen</button>
    <div class="field mt24"><label>Notiz</label>
      <textarea class="input" data-input="wo-note" placeholder="Gut geschlafen, Sitz Stufe 4 …">${esc(w.note)}</textarea></div>
    <button class="btn block danger mt24" data-act="wo-discard">${w.mode === 'edit' ? 'Bearbeitung abbrechen' : 'Training verwerfen'}</button>`;
}

let clockTimer;
const clockHook = (hash) => {
  clearInterval(clockTimer);
  if (hash === '#/workout' && draft() && draft().mode !== 'edit') {
    clockTimer = setInterval(() => {
      const el = document.getElementById('wo-clock');
      if (el && draft()) el.textContent = fmtClock(Date.now() - new Date(draft().startedAt));
    }, 1000);
  }
};
afterRender(clockHook);

const findDE = (key) => draft().exercises.find((e) => e.key === key);
const findSet = (d) => { const de = findDE(d.ex); return [de, de?.sets.find((s) => s.key === d.set)]; };

INPUT['set-w'] = (v, d, el) => {
  const [de, s] = findSet(d); if (!s) return;
  s.weight = v; saveDraft();
  // refresh weight placeholders of the following sets in this card
  const card = el.closest('.ex-card');
  card.querySelectorAll('[data-input="set-w"]').forEach((inp) => {
    const i = +inp.dataset.i;
    if (i > +d.i) { const ph = placeholders(de, i); if (ph.w != null) inp.placeholder = kgStr(ph.w); }
  });
};
INPUT['set-r'] = (v, d) => { const [, s] = findSet(d); if (!s) return; s.reps = v.replace(/[^0-9]/g, ''); saveDraft(); };
INPUT['wo-note'] = (v) => { draft().note = v; saveDraft(); };

ACT['set-done'] = async (d, el) => {
  const [de, s] = findSet(d); if (!s) return;
  if (s.done) { s.done = false; s.pr = null; recompute(de); await saveDraft(true); render(); return; }
  const i = de.sets.indexOf(s);
  const ph = placeholders(de, i);
  if (s.weight === '' && ph.w != null) s.weight = kgStr(ph.w);
  if (s.reps === '' && ph.r != null) s.reps = String(ph.r);
  if (num(s.reps) == null) {
    toast('Trag zuerst die Wiederholungen ein');
    el.closest('.set-grid').querySelector('[data-input="set-r"]').focus();
    return;
  }
  s.done = true;
  const earlier = de.sets.slice(0, i).filter((x) => x.done).map((x) => ({ weight: num(x.weight), reps: num(x.reps), type: x.type }));
  s.pr = A.prFor(de.exerciseId, { weight: num(s.weight), reps: num(s.reps), type: s.type }, { excludeWorkoutId: draft().id, earlier });
  if (s.pr) toast(`${s.pr}! ${setLabel({ weight: num(s.weight), reps: num(s.reps) }, exById(de.exerciseId))}`, { pr: true });
  recompute(de);
  await saveDraft(true);
  render();
};

ACT['set-type'] = async (d) => {
  const [, s] = findSet(d); if (!s) return;
  s.type = { normal: 'warmup', warmup: 'drop', drop: 'normal' }[s.type];
  if (s.type === 'warmup') toast('Aufwärmsatz – zählt nicht für Rekorde', { ms: 1800 });
  if (s.type === 'drop') toast('Dropsatz', { ms: 1400 });
  recompute(findDE(d.ex));
  await saveDraft(true); render();
};
ACT['set-add'] = async (d) => {
  const de = findDE(d.ex);
  const prev = [...de.sets].reverse().find((x) => x.type !== 'warmup');
  const ns = blankSet();
  ns.base = prev?.base ? { ...prev.base } : null;
  de.sets.push(ns); recompute(de); await saveDraft(true); render();
};
ACT['set-remove'] = async (d) => { const de = findDE(d.ex); de.sets.pop(); recompute(de); await saveDraft(true); render(); };

ACT['ex-add'] = () => pickExercise('Übung hinzufügen', async (id) => {
  draft().exercises.push(draftExercise(id));
  await saveDraft(true); render();
  setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 50);
});

ACT['ex-menu'] = (d) => {
  const de = findDE(d.ex); const ex = exById(de.exerciseId);
  openSheet(`<h2>${esc(ex.name)}</h2><p class="sub">${esc(exMeta(ex))}</p>
    <div class="list">
      <button class="li" data-act="ex-move" data-ex="${de.key}" data-dir="-1">${icon('up', 20, 'faint')}<div class="grow li-title">Nach oben</div></button>
      <button class="li" data-act="ex-move" data-ex="${de.key}" data-dir="1">${icon('down', 20, 'faint')}<div class="grow li-title">Nach unten</div></button>
      <button class="li" data-act="ex-swap" data-ex="${de.key}">${icon('swap', 20, 'faint')}<div class="grow li-title">Übung tauschen</div></button>
      <a class="li" href="#/progress/${ex.id}">${icon('chart', 20, 'faint')}<div class="grow li-title">Fortschritt ansehen</div></a>
      <button class="li" data-act="ex-remove" data-ex="${de.key}">${icon('trash', 20, 'danger')}<div class="grow li-title danger">Aus Training entfernen</div></button>
    </div>`);
};
ACT['ex-move'] = async (d) => {
  const list = draft().exercises; const i = list.findIndex((e) => e.key === d.ex); const j = i + +d.dir;
  if (j < 0 || j >= list.length) { closeSheet(); return; }
  [list[i], list[j]] = [list[j], list[i]];
  closeSheet(); await saveDraft(true); render();
};
ACT['ex-swap'] = (d) => pickExercise('Übung tauschen', async (id) => {
  const de = findDE(d.ex); const fresh = draftExercise(id);
  de.exerciseId = id;
  de.note = fresh.note;
  if (!de.sets.some((s) => s.done)) de.sets = fresh.sets; else de.sets.forEach((s) => { s.base = null; });
  recompute(de);
  de.sets.forEach((s) => { s.pr = null; });
  await saveDraft(true); render();
});
ACT['ex-remove'] = async (d) => {
  draft().exercises = draft().exercises.filter((e) => e.key !== d.ex);
  closeSheet(); await saveDraft(true); render();
};

ACT['wo-discard'] = async () => {
  const edit = draft().mode === 'edit';
  const ok = await confirmSheet(edit
    ? { title: 'Bearbeitung abbrechen?', text: 'Das gespeicherte Training bleibt unverändert.', ok: 'Abbrechen', danger: true }
    : { title: 'Training verwerfen?', text: 'Alle Sätze dieses Trainings gehen verloren.', ok: 'Verwerfen', danger: true });
  if (!ok) return;
  const id = draft().id;
  await setMeta('activeWorkout', null);
  go(edit ? `#/history/${id}` : '#/home');
};

ACT['wo-finish'] = async () => {
  const w = draft();
  // save every set that has reps (ticked or typed)
  const rows = [];
  w.exercises.forEach((de) => de.sets.forEach((s) => {
    const reps = num(s.reps);
    if (reps != null && reps > 0) rows.push({ de, s, reps });
  }));
  if (!rows.length) {
    const ok = await confirmSheet({ title: 'Keine Sätze eingetragen', text: 'Möchtest du das Training verwerfen?', ok: 'Verwerfen', danger: true });
    if (ok) { await setMeta('activeWorkout', null); go('#/home'); }
    return;
  }
  const workout = {
    id: w.id, date: w.startedAt, splitId: w.splitId, dayId: w.dayId, dayName: w.dayName,
    durationMin: w.mode === 'edit' ? w.durationMin : Math.max(1, Math.round((Date.now() - new Date(w.startedAt)) / 60000)),
    note: w.note.trim(),
  };
  const sets = rows.map(({ de, s, reps }, order) => ({
    id: uid(), workoutId: w.id, exerciseId: de.exerciseId, order,
    weight: num(s.weight), reps, type: s.type,
  }));
  await saveWorkout(workout, sets);
  if (w.planId && planById(w.planId)) await deletePlan(w.planId);
  await setMeta('activeWorkout', null);
  const prs = w.exercises.reduce((a, e) => a + e.sets.filter((s) => s.pr).length, 0);
  const volume = sets.filter(A.isWorking).reduce((a, s) => a + (s.weight || 0) * s.reps, 0);
  if (w.mode === 'edit') { go(`#/history/${w.id}`, () => toast('Training aktualisiert')); return; }
  go('#/home', () => openSheet(`<div class="center"><div class="badge" style="margin:8px auto 12px">${icon('check', 14)} Gespeichert</div>
      <h2>Starkes Training</h2><p class="sub">${esc(w.dayName)} · ${fmtDateLong(w.startedAt)}</p></div>
    <div class="grid2">
      <div class="stat"><div class="stat-label">Dauer</div><div class="stat-value">${fmtInt(workout.durationMin)}<small>min</small></div></div>
      <div class="stat"><div class="stat-label">Sätze</div><div class="stat-value">${sets.length}</div></div>
      <div class="stat"><div class="stat-label">Volumen</div><div class="stat-value">${fmtInt(volume)}<small>kg</small></div></div>
      <div class="stat"><div class="stat-label">Rekorde</div><div class="stat-value ${prs ? 'gold' : ''}">${prs}</div></div>
    </div>
    <button class="btn primary block mt16" data-act="sheet-close">Fertig</button>`));
};

/** Start the workout described by a plan; the plan is removed once the workout is saved. */
export async function startPlan(planId) {
  if (draft()) { toast('Es läuft bereits ein Training'); go('#/workout'); return; }
  const p = planById(planId);
  if (!p) return;
  const w = {
    id: uid(), mode: 'new', startedAt: new Date().toISOString(), planId: p.id,
    splitId: p.splitId || null, dayId: p.dayId || null, dayName: p.name, note: p.note || '', exercises: [],
  };
  S.meta.activeWorkout = w;
  w.exercises = p.exercises.filter((e) => exById(e.exerciseId)).map((e) => draftExercise(e.exerciseId, e.sets.length, e.sets));
  await saveDraft(true);
  go('#/workout');
}

/** Load a saved workout into the editor. */
export async function editWorkout(id) {
  if (draft()) { toast('Beende zuerst das laufende Training'); go('#/workout'); return; }
  const w = workoutById(id);
  const sets = setsOfWorkout(id);
  const exercises = [];
  for (const s of sets) {
    let de = exercises[exercises.length - 1];
    if (!de || de.exerciseId !== s.exerciseId) { de = { key: uid(), exerciseId: s.exerciseId, sets: [] }; exercises.push(de); }
    de.sets.push({ key: uid(), weight: kgStr(s.weight), reps: String(s.reps), type: s.type, done: true, pr: null });
  }
  S.meta.activeWorkout = {
    id: w.id, mode: 'edit', startedAt: w.date, durationMin: w.durationMin, splitId: w.splitId, dayId: w.dayId,
    dayName: w.dayName, note: w.note || '', exercises,
  };
  await saveDraft(true);
  go('#/workout');
}

route(/^#\/(home)?$/, viewHome);
route(/^#\/workout$/, viewWorkout);
