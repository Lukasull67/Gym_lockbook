// Settings: split management, exercise library, bodyweight, backup.

import {
  S, exById, activeSplit, splitById, saveSplit, deleteSplit, setActiveSplit, splitFromTemplate,
  newDay, newItem, addBodyweight, exportData, importData, resetAll, setMeta, isBodyweight,
} from '../store.js';
import * as A from '../analytics.js';
import { TEMPLATES, MUSCLES } from '../data.js';
import { esc, icon, num, fmtKg, fmt, relDay, dayKey, uid } from '../util.js';
import { openSheet, closeSheet, confirmSheet, toast } from '../ui.js';
import { ACT, INPUT, CHANGE, route, render, go, ui, exMeta, pickExercise, editExerciseSheet } from '../core.js';

export const APP_VERSION = '1.5.0';
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;

// ======================= SETTINGS =======================
function viewSettings() {
  const split = activeSplit();
  const next = A.nextDay(split);
  const bw = S.bodyweight[S.bodyweight.length - 1];
  const lb = S.meta.lastBackupAt;
  const active = S.exercises.filter((e) => !e.archived).length;
  return `<header class="page-head"><h1>Mehr</h1></header>
    ${!isStandalone() ? `<div class="card row mb16">
      <span class="icon-btn filled">${icon('download', 20, 'accent')}</span>
      <div class="grow small"><b>Als App installieren:</b> In Safari auf <b>Teilen</b> tippen → <b>Zum Home-Bildschirm</b>.</div></div>` : ''}

    <div class="section-title">Aktiver Split</div>
    ${split ? `<div class="card">
      <div class="row between"><div><div style="font-family:var(--font-display);font-size:var(--fs-xl);font-weight:700">${esc(split.name)}</div>
        <div class="small muted">Rotation · ${split.days.length} Tage · so oft du willst</div></div>
        <span class="badge">Aktiv</span></div>
      <div class="chips mt12">${split.days.map((d) => `<span class="chip ${d.id === next?.id ? 'on' : ''}">${esc(d.name)}</span>`).join('')}</div>
      <div class="grid2 mt16">
        <a class="btn" href="#/split/${split.id}">${icon('edit', 18)} Bearbeiten</a>
        <button class="btn" data-act="split-switch">${icon('swap', 18)} Wechseln</button>
      </div></div>` : `<button class="btn primary block" data-act="split-switch">Split wählen</button>`}

    <div class="section-title">Training</div>
    <div class="list">
      <a class="li" href="#/exercises"><span class="icon-btn filled">${icon('dumbbell', 20, 'accent')}</span>
        <div class="grow"><div class="li-title">Übungen</div><div class="li-sub">${active} in deiner Bibliothek</div></div>${icon('chevR', 18, 'chev')}</a>
      <button class="li" data-act="bw-open"><span class="icon-btn filled">${icon('scale', 20, 'accent')}</span>
        <div class="grow"><div class="li-title">Körpergewicht</div><div class="li-sub">${bw ? `${fmtKg(bw.kg)} kg · ${relDay(bw.date)}` : 'Noch nicht eingetragen'}</div></div>${icon('chevR', 18, 'chev')}</button>
      <div class="li"><span class="icon-btn filled">${icon('bolt', 20, 'accent')}</span>
        <div class="grow"><div class="li-title">Reserve abfragen</div><div class="li-sub wrap">Nach jedem Satz tippen, wie viele Wdh. noch gegangen wären. Das macht Empfehlungen genauer.</div></div>
        <button class="toggle ${S.meta.askRir !== false ? 'on' : ''}" data-act="toggle-rir" aria-label="Reserve abfragen"></button></div>
    </div>

    <div class="section-title">Daten</div>
    <div class="list">
      <button class="li" data-act="backup-export"><span class="icon-btn filled">${icon('download', 20, 'accent')}</span>
        <div class="grow"><div class="li-title">Backup exportieren</div><div class="li-sub">${lb ? `Letztes Backup ${relDay(lb)}` : 'Noch kein Backup'}</div></div></button>
      <button class="li" data-act="backup-import"><span class="icon-btn filled">${icon('upload', 20, 'accent')}</span>
        <div class="grow"><div class="li-title">Backup importieren</div><div class="li-sub">Ersetzt alle aktuellen Daten</div></div></button>
      <button class="li" data-act="csv-export"><span class="icon-btn filled">${icon('table', 20, 'accent')}</span>
        <div class="grow"><div class="li-title">CSV exportieren</div><div class="li-sub">Für Excel, Numbers oder Python</div></div></button>
    </div>
    <input type="file" id="import-file" accept=".json,application/json" class="hidden" data-change="backup-file">

    <div class="section-title">App</div>
    <div class="card">
      <div class="kv"><span class="muted">Version</span><span>${APP_VERSION}</span></div>
      <div class="kv"><span class="muted">Speicher</span><span>${ui.persisted ? 'Dauerhaft' : 'Standard'}</span></div>
      <div class="kv"><span class="muted">Daten</span><span>${S.workouts.length} Trainings · ${S.sets.length} Sätze</span></div>
    </div>
    <button class="btn block danger mt16" data-act="reset-all">Alle Daten zurücksetzen</button>
    <p class="small faint center mt16">Alle Daten bleiben auf diesem Gerät. Mach regelmäßig ein Backup.</p>`;
}

ACT['toggle-rir'] = async () => { await setMeta('askRir', S.meta.askRir === false); render(); };

// ---------- split switching ----------
ACT['split-switch'] = () => {
  const current = activeSplit();
  const mine = S.splits.filter((s) => s.id !== current?.id);
  openSheet(`<h2>Split wechseln</h2><p class="sub">Dein Verlauf bleibt vollständig erhalten – Rekorde und Diagramme hängen an den Übungen, nicht am Split.</p>
    ${mine.length ? `<div class="section-title" style="margin-top:0">Deine Splits</div><div class="list mb16">${mine.map((s) => `
      <button class="li" data-act="split-activate" data-id="${s.id}"><div class="grow"><div class="li-title">${esc(s.name)}</div>
        <div class="li-sub">${s.days.map((d) => esc(d.name)).join(' · ')}</div></div>${icon('chevR', 18, 'chev')}</button>`).join('')}</div>` : ''}
    <div class="section-title" style="margin-top:0">Vorlagen</div>
    <div class="stack">${TEMPLATES.map((t) => `
      <button class="tpl" data-act="split-template" data-id="${t.id}">
        <div class="row between"><b>${esc(t.name)}</b><span class="small faint">${t.days.length} ${t.days.length === 1 ? 'Tag' : 'Tage'}</span></div>
        <div class="small muted mt8">${esc(t.desc)}</div>
        <div class="days">${t.days.map((d) => esc(d.name)).join(' → ')}</div>
      </button>`).join('')}</div>`);
};
ACT['split-activate'] = async (d) => {
  await setActiveSplit(d.id); closeSheet(); toast(`${splitById(d.id).name} ist aktiv`); render();
};
ACT['split-template'] = async (d) => {
  const sp = await splitFromTemplate(d.id);
  await setActiveSplit(sp.id);
  closeSheet(); toast(`${sp.name} angelegt – passe die Übungen an`);
  go(`#/split/${sp.id}`);
};

// ======================= SPLIT EDITOR =======================
function viewSplitEdit(id) {
  const sp = splitById(id);
  if (!sp) return `<a class="back" href="#/settings">${icon('chevL', 20)} Mehr</a><div class="empty">Split nicht gefunden.</div>`;
  const isActive = activeSplit()?.id === sp.id;
  return `<a class="back" href="#/settings">${icon('chevL', 20)} Mehr</a>
    <header class="page-head"><h1>Split bearbeiten</h1></header>
    <div class="field mb16"><label>Name</label><input class="input" data-change="split-name" data-id="${sp.id}" value="${esc(sp.name)}"></div>
    ${isActive ? '' : `<button class="btn primary block mb16" data-act="split-activate" data-id="${sp.id}">Als aktiven Split nutzen</button>`}
    <p class="small muted mb16">Die Tage laufen als Rotation: Nach dem letzten Tag beginnt es wieder von vorn. Trainiere so oft du willst – 2× oder 6× pro Woche.</p>
    ${sp.days.map((d, di) => `<div class="day-edit">
      <div class="row">
        <input class="input title grow" data-change="day-name" data-split="${sp.id}" data-day="${d.id}" value="${esc(d.name)}" aria-label="Name des Tages">
        <div class="handle-btns">
          <button class="icon-btn" data-act="day-move" data-split="${sp.id}" data-day="${d.id}" data-dir="-1" aria-label="Nach oben" ${di === 0 ? 'disabled' : ''}>${icon('up', 20)}</button>
          <button class="icon-btn" data-act="day-move" data-split="${sp.id}" data-day="${d.id}" data-dir="1" aria-label="Nach unten" ${di === sp.days.length - 1 ? 'disabled' : ''}>${icon('down', 20)}</button>
          <button class="icon-btn" data-act="day-delete" data-split="${sp.id}" data-day="${d.id}" aria-label="Tag löschen">${icon('trash', 20)}</button>
        </div>
      </div>
      ${d.items.map((it, ii) => {
        const ex = exById(it.exerciseId);
        return `<div class="item-row">
          <div class="grow item-name">${esc(ex?.name || '?')}</div>
          <div class="stepper"><button data-act="item-sets" data-split="${sp.id}" data-day="${d.id}" data-i="${ii}" data-dir="-1" aria-label="Weniger Sätze">${icon('minus', 16)}</button>
            <span>${it.targetSets}×</span>
            <button data-act="item-sets" data-split="${sp.id}" data-day="${d.id}" data-i="${ii}" data-dir="1" aria-label="Mehr Sätze">${icon('plus', 16)}</button></div>
          <button class="icon-btn" data-act="item-move" data-split="${sp.id}" data-day="${d.id}" data-i="${ii}" aria-label="Nach oben" ${ii === 0 ? 'disabled' : ''}>${icon('up', 18)}</button>
          <button class="icon-btn" data-act="item-remove" data-split="${sp.id}" data-day="${d.id}" data-i="${ii}" aria-label="Entfernen">${icon('x', 18)}</button>
        </div>`;
      }).join('')}
      <button class="text-btn row" style="gap:var(--sp-2)" data-act="item-add" data-split="${sp.id}" data-day="${d.id}">${icon('plus', 18)} Übung hinzufügen</button>
    </div>`).join('')}
    <button class="btn block" data-act="day-add" data-split="${sp.id}">${icon('plus', 18)} Tag hinzufügen</button>
    <p class="small faint mt8 center">Die Satzzahl ist nur ein Startwert – im Training übernimmt die App die Sätze vom letzten Mal.</p>
    ${S.splits.length > 1 ? `<button class="btn block danger mt24" data-act="split-delete" data-id="${sp.id}">Split löschen</button>` : ''}`;
}

const spOf = (d) => splitById(d.split);
const dayOf = (d) => spOf(d).days.find((x) => x.id === d.day);
const saveAnd = async (sp) => { await saveSplit(sp); render(); };

CHANGE['split-name'] = async (v, d) => { const sp = splitById(d.id); sp.name = v.trim() || sp.name; await saveSplit(sp); toast('Gespeichert'); };
CHANGE['day-name'] = async (v, d) => { const sp = spOf(d); const day = dayOf(d); day.name = v.trim() || day.name; await saveSplit(sp); };
ACT['day-move'] = async (d) => {
  const sp = spOf(d); const i = sp.days.findIndex((x) => x.id === d.day); const j = i + +d.dir;
  if (j < 0 || j >= sp.days.length) return;
  [sp.days[i], sp.days[j]] = [sp.days[j], sp.days[i]]; await saveAnd(sp);
};
ACT['day-delete'] = async (d) => {
  const sp = spOf(d);
  if (sp.days.length === 1) { toast('Ein Split braucht mindestens einen Tag'); return; }
  const ok = await confirmSheet({ title: `„${dayOf(d).name}“ löschen?`, text: 'Bisherige Trainings dieses Tages bleiben im Verlauf.', ok: 'Löschen', danger: true });
  if (!ok) return;
  sp.days = sp.days.filter((x) => x.id !== d.day); await saveAnd(sp);
};
ACT['day-add'] = async (d) => {
  const sp = spOf(d); sp.days.push(newDay(`Tag ${sp.days.length + 1}`)); await saveAnd(sp);
  setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 50);
};
ACT['item-sets'] = async (d) => {
  const sp = spOf(d); const it = dayOf(d).items[+d.i];
  it.targetSets = Math.min(10, Math.max(1, it.targetSets + +d.dir)); await saveAnd(sp);
};
ACT['item-move'] = async (d) => {
  const sp = spOf(d); const items = dayOf(d).items; const i = +d.i;
  if (i === 0) return;
  [items[i - 1], items[i]] = [items[i], items[i - 1]]; await saveAnd(sp);
};
ACT['item-remove'] = async (d) => { const sp = spOf(d); dayOf(d).items.splice(+d.i, 1); await saveAnd(sp); };
ACT['item-add'] = (d) => pickExercise(`Zu „${dayOf(d).name}“ hinzufügen`, async (id) => {
  const sp = spOf(d); dayOf(d).items.push(newItem(id, 3)); await saveAnd(sp);
});
ACT['split-delete'] = async (d) => {
  const sp = splitById(d.id);
  const ok = await confirmSheet({ title: `„${sp.name}“ löschen?`, text: 'Deine Trainings bleiben im Verlauf erhalten.', ok: 'Löschen', danger: true });
  if (!ok) return;
  await deleteSplit(d.id); toast('Split gelöscht'); go('#/settings');
};

// ======================= EXERCISES =======================
function exerciseList() {
  const q = ui.exQuery.trim().toLowerCase();
  const all = S.exercises.filter((e) => !q || e.name.toLowerCase().includes(q) || e.muscles.some((m) => m.toLowerCase().includes(q)));
  const groups = [...MUSCLES, 'Sonstige'].map((m) => [m, all.filter((e) => !e.archived && (e.muscles[0] || 'Sonstige') === m)]).filter(([, l]) => l.length);
  const archived = all.filter((e) => e.archived);
  const row = (e) => `<button class="li" data-act="ex-edit" data-id="${e.id}">
      <div class="grow"><div class="li-title">${esc(e.name)}</div><div class="li-sub">${esc(exMeta(e))}</div></div>${icon('chevR', 18, 'chev')}</button>`;
  return `${groups.map(([m, l]) => `<div class="section-title">${esc(m)}<span class="faint" style="text-transform:none;letter-spacing:0">${l.length}</span></div>
      <div class="list">${l.sort((a, b) => a.name.localeCompare(b.name, 'de')).map(row).join('')}</div>`).join('')}
    ${archived.length ? `<div class="section-title">Archiviert</div><div class="list">${archived.map(row).join('')}</div>` : ''}
    ${!groups.length && !archived.length ? '<div class="empty">Keine Übung gefunden.</div>' : ''}`;
}
function viewExercises() {
  return `<a class="back" href="#/settings">${icon('chevL', 20)} Mehr</a>
    <header class="page-head"><h1>Übungen</h1><button class="btn primary sm" data-act="ex-new">${icon('plus', 16)} Neu</button></header>
    <div class="search">${icon('search', 18)}<input class="input" data-input="ex-q" value="${esc(ui.exQuery)}" placeholder="Übung oder Muskel suchen"></div>
    <div id="ex-list">${exerciseList()}</div>`;
}
INPUT['ex-q'] = (v) => { ui.exQuery = v; document.getElementById('ex-list').innerHTML = exerciseList(); };
ACT['ex-new'] = () => editExerciseSheet(null);

// ======================= BODYWEIGHT =======================
ACT['bw-open'] = () => {
  const last = S.bodyweight.slice(-6).reverse();
  openSheet(`<h2>Körpergewicht</h2><p class="sub">Einmal pro Tag eintragen reicht.</p>
    <div class="row"><input class="input grow" id="bw-in" inputmode="decimal" placeholder="${last[0] ? String(last[0].kg).replace('.', ',') : '80'}">
      <button class="btn primary" data-act="bw-save">Speichern</button></div>
    ${last.length ? `<div class="card mt16">${last.map((b) => `<div class="kv"><span class="muted">${relDay(b.date)}</span><span class="num">${fmtKg(b.kg)} kg</span></div>`).join('')}</div>` : ''}`);
  setTimeout(() => document.getElementById('bw-in')?.focus(), 250);
};
ACT['bw-save'] = async () => {
  const v = num(document.getElementById('bw-in').value);
  if (v == null || v < 20 || v > 400) { toast('Gib ein gültiges Gewicht ein'); return; }
  await addBodyweight(v); closeSheet(); toast('Körpergewicht gespeichert'); render();
};

// ======================= BACKUP =======================
async function shareOrDownload(filename, text, mime) {
  const blob = new Blob([text], { type: mime });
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

ACT['backup-export'] = async () => {
  const ok = await shareOrDownload(`gym-logbook-${dayKey(new Date())}.json`, JSON.stringify(exportData(), null, 1), 'application/json');
  if (ok) { await setMeta('lastBackupAt', new Date().toISOString()); toast('Backup erstellt'); render(); }
};
ACT['backup-import'] = () => document.getElementById('import-file').click();
CHANGE['backup-file'] = async (v, d, el) => {
  const file = el.files[0]; el.value = '';
  if (!file) return;
  let data;
  try { data = JSON.parse(await file.text()); } catch { toast('Die Datei konnte nicht gelesen werden'); return; }
  const n = data.workouts?.length ?? 0;
  const ok = await confirmSheet({ title: 'Backup importieren?', text: `${n} Trainings werden geladen. Deine aktuellen Daten werden dabei ersetzt.`, ok: 'Importieren', danger: true });
  if (!ok) return;
  await importData(data); toast('Backup importiert'); go('#/home');
};

ACT['csv-export'] = async () => {
  const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const rows = [['datum', 'training', 'uebung', 'muskeln', 'satz', 'typ', 'gewicht_kg', 'wdh', 'reserve', 'e1rm_kg', 'pro_seite'].join(',')];
  const byW = new Map(S.workouts.map((w) => [w.id, w]));
  [...S.sets].sort((a, b) => (byW.get(a.workoutId)?.date || '').localeCompare(byW.get(b.workoutId)?.date || '') || a.order - b.order)
    .forEach((s) => {
      const w = byW.get(s.workoutId); const ex = exById(s.exerciseId);
      if (!w) return;
      const e = isBodyweight(ex) ? null : A.e1rm(s.weight, s.reps);
      rows.push([w.date.slice(0, 10), q(w.dayName), q(ex?.name), q(ex?.muscles.join('/')), s.order + 1, s.type, s.weight ?? '', s.reps, s.rir ?? '', e ? e.toFixed(1) : '', ex?.perSide ? 1 : 0].join(','));
    });
  await shareOrDownload(`gym-logbook-${dayKey(new Date())}.csv`, rows.join('\n'), 'text/csv');
};

ACT['reset-all'] = async () => {
  const ok = await confirmSheet({ title: 'Alle Daten zurücksetzen?', text: 'Alle Trainings, Splits und Übungen werden gelöscht und der Startzustand wiederhergestellt. Mach vorher ein Backup – das lässt sich nicht rückgängig machen.', ok: 'Alles löschen', danger: true });
  if (!ok) return;
  await resetAll(); toast('Zurückgesetzt'); go('#/home');
};

route(/^#\/settings$/, viewSettings);
route(/^#\/split\/(.+)$/, viewSplitEdit);
route(/^#\/exercises$/, viewExercises);
