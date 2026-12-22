// Settings: split management, exercise library, bodyweight, backup.

import {
  S, exById, activeSplit, splitById, saveSplit, deleteSplit, setActiveSplit, splitFromTemplate,
  newDay, newItem, exportData, importData, resetAll, setMeta, isBodyweight,
} from '../store.js';
import * as A from '../analytics.js';
import * as C from '../cloud.js';
import { TEMPLATES, MUSCLES } from '../data.js';
import { esc, icon, fmtKg, relDay, dayKey } from '../util.js';
import { openSheet, updateSheet, closeSheet, confirmSheet, toast, sheet, shareOrDownload } from '../ui.js';
import { link, unlink, linkedNext, inSuperset } from '../training.js';
import { deloadStatus } from './deload.js';
import { isLight } from '../deload.js';
import { ACT, INPUT, CHANGE, route, render, go, ui, exMeta, pickExercise, editExerciseSheet } from '../core.js';

export const APP_VERSION = '1.9.0';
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
      <button class="li" data-act="deload-open"><span class="icon-btn filled">${icon('leaf', 20, 'accent')}</span>
        <div class="grow"><div class="li-title">Leichte Woche ${isLight() ? '<span class="badge" style="margin-left:var(--sp-2)">Aktiv</span>' : ''}</div><div class="li-sub wrap">${esc(deloadStatus())}</div></div>${icon('chevR', 18, 'chev')}</button>
      <a class="li" href="#/bodyweight"><span class="icon-btn filled">${icon('scale', 20, 'accent')}</span>
        <div class="grow"><div class="li-title">Körpergewicht</div><div class="li-sub">${bw ? `${fmtKg(bw.kg)} kg · ${relDay(bw.date)}` : 'Noch nicht eingetragen'}</div></div>${icon('chevR', 18, 'chev')}</a>
      <div class="li"><span class="icon-btn filled">${icon('bolt', 20, 'accent')}</span>
        <div class="grow"><div class="li-title">Reserve abfragen</div><div class="li-sub wrap">Nach jedem Satz tippen, wie viele Wdh. noch gegangen wären. Das macht Empfehlungen genauer.</div></div>
        <button class="toggle ${S.meta.askRir !== false ? 'on' : ''}" data-act="toggle-rir" aria-label="Reserve abfragen"></button></div>
    </div>

    <div class="section-title">Daten</div>
    <div class="list">
      <button class="li" data-act="cloud-open"><span class="icon-btn filled">${icon('cloud', 20, C.cloud()?.error ? 'danger' : 'accent')}</span>
        <div class="grow"><div class="li-title">Automatische Sicherung</div><div class="li-sub wrap">${esc(cloudStatus())}</div></div>${icon('chevR', 18, 'chev')}</button>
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
    <p class="small faint center mt16">Wenn du das App-Symbol vom Home-Bildschirm löschst, löscht iOS auch alle Daten in der App. ${C.cloud() ? 'Deine Sicherung auf GitHub bleibt erhalten.' : 'Richte deshalb die automatische Sicherung ein.'}</p>`;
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
          <div class="grow item-name">${esc(ex?.name || '?')}${inSuperset(d.items, ii) ? `<div class="item-ss">${icon('link', 14)} Supersatz</div>` : ''}</div>
          <div class="stepper"><button data-act="item-sets" data-split="${sp.id}" data-day="${d.id}" data-i="${ii}" data-dir="-1" aria-label="Weniger Sätze">${icon('minus', 16)}</button>
            <span>${it.targetSets}×</span>
            <button data-act="item-sets" data-split="${sp.id}" data-day="${d.id}" data-i="${ii}" data-dir="1" aria-label="Mehr Sätze">${icon('plus', 16)}</button></div>
          <button class="icon-btn" data-act="item-move" data-split="${sp.id}" data-day="${d.id}" data-i="${ii}" aria-label="Nach oben" ${ii === 0 ? 'disabled' : ''}>${icon('up', 18)}</button>
          <button class="icon-btn" data-act="item-remove" data-split="${sp.id}" data-day="${d.id}" data-i="${ii}" aria-label="Entfernen">${icon('x', 18)}</button>
        </div>`;
      }).join('')}
      <div class="row between"><button class="text-btn row" style="gap:var(--sp-2)" data-act="item-add" data-split="${sp.id}" data-day="${d.id}">${icon('plus', 18)} Übung</button>
        ${d.items.length > 1 ? `<button class="text-btn row" style="gap:var(--sp-2)" data-act="ss-open" data-split="${sp.id}" data-day="${d.id}">${icon('link', 18)} Supersätze</button>` : ''}</div>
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
// supersets of a split day: every pair of neighbours can be joined
function ssHtml(c) {
  const { items } = dayOf(c), name = (i) => esc(exById(items[i].exerciseId)?.name || '?');
  return `<h2>Supersätze</h2><p class="sub">Verbundene Übungen machst du im Wechsel, Pause ist erst danach. Es gehen Übungen, die direkt nacheinander stehen.</p>
    <div class="list">${items.slice(0, -1).map((_, i) => `<div class="li"><div class="grow"><div class="li-title">${name(i)}</div><div class="li-sub">mit ${name(i + 1)}</div></div>
      <button class="toggle ${linkedNext(items, i) ? 'on' : ''}" data-act="ss-toggle" data-i="${i}" aria-label="${name(i)} mit ${name(i + 1)} verbinden"></button></div>`).join('')}</div>
    <button class="btn primary block mt16" data-act="sheet-close">Fertig</button>`;
}
ACT['ss-open'] = (d) => { const c = { split: d.split, day: d.day }; openSheet(ssHtml(c), c); };
ACT['ss-toggle'] = async (d) => {
  const c = sheet(), { items } = dayOf(c), i = +d.i;
  if (linkedNext(items, i)) unlink(items, i); else link(items, i);
  await saveAnd(spOf(c)); updateSheet(ssHtml(c));
};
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

// ======================= AUTOMATIC BACKUP =======================
const REPO_NAME = 'gym-logbook-backup';
const when = (iso) => `${relDay(iso)}, ${new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`;

export function cloudStatus() {
  const c = C.cloud();
  if (!c) return 'Aus. Deine Daten liegen nur auf diesem Gerät.';
  if (c.error && c.error.code !== 'offline') return `Gestoppt: ${c.error.message}`;
  if (C.isSyncing()) return 'Wird gesichert …';
  const last = c.lastAt ? `Zuletzt gesichert ${when(c.lastAt)}` : 'Noch nicht gesichert';
  return c.dirty ? `${last}. Neue Änderungen folgen, sobald du online bist.` : last;
}

function setupHtml({ repo, token = '', error = '', busy = false }) {
  const newRepo = `https://github.com/new?${new URLSearchParams({ name: REPO_NAME, visibility: 'private', description: 'Sicherung meines Gym Logbooks' })}`;
  const newToken = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({ name: 'Gym Logbook', description: 'Automatische Sicherung', contents: 'write', expires_in: 'none' })}`;
  return `<h2>Automatische Sicherung</h2>
    <p class="sub">Die App speichert nach jeder Änderung in ein privates GitHub-Repo, das nur du siehst. Einmal einrichten, etwa 3 Minuten.</p>
    <ol class="steps">
      <li><div><b>Privates Repo anlegen</b><p>Alles ist ausgefüllt. Prüfe, dass „Private“ gewählt ist, und tippe auf „Create repository“.</p>
        <a class="btn sm" href="${esc(newRepo)}" target="_blank" rel="noopener">Repo anlegen</a></div></li>
      <li><div><b>Schlüssel erstellen</b><p>Wähle bei „Repository access“ die Option „Only select repositories“ und dann ${REPO_NAME}. Danach „Generate token“ und kopieren.</p>
        <a class="btn sm" href="${esc(newToken)}" target="_blank" rel="noopener">Schlüssel erstellen</a></div></li>
      <li><div class="grow"><b>Hier verbinden</b>
        <div class="field mt8"><label>Repo</label><input class="input" id="cloud-repo" value="${esc(repo)}" placeholder="name/${REPO_NAME}" autocapitalize="off" autocorrect="off" spellcheck="false"></div>
        <div class="field mt8"><label>Schlüssel</label><input class="input" id="cloud-token" type="password" value="${esc(token)}" placeholder="github_pat_…" autocomplete="off" autocapitalize="off" spellcheck="false"></div>
        ${error ? `<p class="form-error" role="alert">${esc(error)}</p>` : ''}</div></li>
    </ol>
    <button class="btn primary block mt16" data-act="cloud-connect" ${busy ? 'disabled' : ''}>${busy ? 'Verbinde …' : 'Verbinden und sichern'}</button>
    <p class="small faint mt8">Der Schlüssel bleibt auf diesem Gerät. Gib ihn niemandem weiter.</p>`;
}

const guessRepo = () => {
  const owner = location.hostname.endsWith('.github.io') ? location.hostname.split('.')[0] : '';
  return C.cloud()?.repo || (owner ? `${owner}/${REPO_NAME}` : '');
};

ACT['cloud-open'] = () => {
  const c = C.cloud();
  if (!c || c.error?.code === 'auth' || c.error?.code === 'missing') { openSheet(setupHtml({ repo: guessRepo(), error: c?.error?.message })); return; }
  openSheet(`<h2>Automatische Sicherung</h2><p class="sub">${esc(cloudStatus())}</p>
    <div class="card"><div class="kv"><span class="muted">Repo</span><span style="overflow-wrap:anywhere;text-align:right">${esc(c.repo)}</span></div>
      <div class="kv"><span class="muted">Auf diesem Gerät</span><span>${S.workouts.length} Trainings</span></div></div>
    <div class="stack mt16">
      ${c.error?.code === 'conflict' ? '' : '<button class="btn primary block" data-act="cloud-now">Jetzt sichern</button>'}
      <button class="btn ${c.error?.code === 'conflict' ? 'primary' : ''} block" data-act="cloud-compare">Sicherung ansehen und laden</button>
      <button class="btn block ghost" data-act="cloud-off">Verbindung trennen</button>
    </div>`);
};

/** Lets the user pick between the stored backup and the data on this device. */
function chooseSheet(cfg, remote) {
  const ws = remote.data.workouts || [];
  const line = (list) => {
    const last = list.map((w) => w.date).sort().pop();
    return `${list.length} Training${list.length === 1 ? '' : 's'}${last ? `, letztes ${relDay(last)}` : ''}`;
  };
  openSheet(`<h2>Welche Daten willst du behalten?</h2>
    <p class="sub">Auf GitHub liegt schon eine Sicherung.</p>
    <div class="card"><div class="kv"><span class="muted">Sicherung</span><span>${line(ws)}</span></div>
      <div class="kv"><span class="muted">Dieses Gerät</span><span>${line(S.workouts)}</span></div></div>
    <div class="stack mt16">
      <button class="btn ${ws.length >= S.workouts.length ? 'primary' : ''} block" data-act="cloud-restore">Sicherung laden</button>
      <button class="btn ${ws.length < S.workouts.length ? 'primary' : ''} block" data-act="cloud-keep">Daten von diesem Gerät sichern</button>
      <button class="btn block ghost" data-act="sheet-close">Abbrechen</button>
    </div>
    <p class="small faint mt8">„Sicherung laden“ ersetzt die Daten auf diesem Gerät. Ältere Sicherungen bleiben auf GitHub im Verlauf.</p>`, { cfg, remote });
}

const finishSync = async (ok) => {
  closeSheet(); render();
  toast(ok ? 'Alles gesichert' : C.cloud()?.error?.message || 'Sicherung folgt, sobald du online bist');
};

ACT['cloud-connect'] = async () => {
  const repo = document.getElementById('cloud-repo').value.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/(\.git)?\/*$/, '');
  const token = document.getElementById('cloud-token').value.trim();
  const fail = (error) => updateSheet(setupHtml({ repo, token, error }));
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) { fail('Gib das Repo als name/repo an'); return; }
  if (!token) { fail('Füge den Schlüssel ein'); return; }
  const mine = sheet();
  updateSheet(setupHtml({ repo, token, busy: true }));
  let found;
  try { found = await C.probe(repo, token); } catch (e) { if (sheet() === mine) fail(e.message); return; }
  if (sheet() !== mine) return; // closed meanwhile
  if (found.remote) chooseSheet(found.cfg, found.remote);
  else await finishSync(await C.adopt(found.cfg, null));
};
ACT['cloud-now'] = async () => {
  await setMeta('cloud', { ...C.cloud(), dirty: true });
  await finishSync(await C.sync());
};
ACT['cloud-compare'] = async () => {
  const cfg = C.cloud();
  const remote = await C.fetchRemote(cfg);
  if (remote) chooseSheet(cfg, remote); else toast('Noch keine Sicherung vorhanden');
};
ACT['cloud-keep'] = async () => { const { cfg, remote } = sheet(); await finishSync(await C.adopt(cfg, remote)); };
ACT['cloud-restore'] = async () => {
  const { cfg, remote } = sheet();
  if (S.meta.activeWorkout) { closeSheet(); toast('Beende zuerst das laufende Training'); go('#/workout'); return; }
  await C.restore(cfg, remote); toast('Sicherung geladen'); go('#/home');
};
ACT['cloud-off'] = async () => {
  const ok = await confirmSheet({ title: 'Sicherung trennen?', text: 'Neue Trainings werden dann nicht mehr gesichert. Die Sicherung auf GitHub bleibt liegen.', ok: 'Trennen', danger: true });
  if (!ok) return;
  await C.disconnect(); toast('Sicherung getrennt'); render();
};

// ======================= BACKUP =======================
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
  await importData(data); C.sync(); toast('Backup importiert'); go('#/home');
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
  const ok = await confirmSheet({ title: 'Alle Daten zurücksetzen?', text: 'Alle Trainings, Splits und Übungen auf diesem Gerät werden gelöscht. Die automatische Sicherung wird getrennt, die Datei auf GitHub bleibt liegen.', ok: 'Alles löschen', danger: true });
  if (!ok) return;
  await C.disconnect(); // must happen first, so the empty state is never uploaded
  await resetAll(); toast('Zurückgesetzt'); go('#/home');
};

route(/^#\/settings$/, viewSettings);
route(/^#\/split\/(.+)$/, viewSplitEdit);
route(/^#\/exercises$/, viewExercises);
