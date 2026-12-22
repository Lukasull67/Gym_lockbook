// Router, event delegation and shared helpers used by all views.

import { S, exById, isBodyweight } from './store.js';
import { icon, esc, fmtKg } from './util.js';
import { sheet, closeSheet, openSheet, updateSheet, a11y } from './ui.js';
import { MUSCLES, EQUIPMENT } from './data.js';
import { DEFAULT_STEP, DEFAULT_MIN, DEFAULT_MAX } from './recommend.js';
import { saveExercise, newExercise, exByName, exerciseHasSets, deleteExercise, saveSplit } from './store.js';
import { toast } from './ui.js';
import { linkedNext, inSuperset } from './training.js';

export const ACT = {};     // click handlers:  data-act="name"
export const INPUT = {};   // input handlers:  data-input="name"
export const CHANGE = {};  // change handlers: data-change="name"
export const ui = { progressTab: 'exercises', progressQuery: '', exQuery: '', metric: {} };

const routes = [];
export const route = (re, fn) => routes.push([re, fn]);

let afterHooks = [];
export const afterRender = (fn) => afterHooks.push(fn);
afterRender(() => a11y());

const app = () => document.getElementById('app');

export function render({ keepScroll = true } = {}) {
  const hash = location.hash || '#/home';
  for (const [re, fn] of routes) {
    const m = hash.match(re);
    if (!m) continue;
    const y = window.scrollY;
    afterHooks.forEach((h) => h.cleanup?.());
    app().innerHTML = fn(...m.slice(1));
    renderTabbar(hash);
    if (keepScroll) window.scrollTo(0, y);
    afterHooks.forEach((h) => h(hash));
    return;
  }
  location.hash = '#/home';
}

let pendingNav = null;
const runPending = () => { const f = pendingNav; pendingNav = null; f?.(); };

/** Navigate; `then` runs once the new view is rendered (e.g. to open a sheet). */
export const go = (hash, then) => {
  pendingNav = then || null;
  if (location.hash === hash) { closeSheet(); render(); runPending(); }
  else location.hash = hash;
};

const TABS = [
  ['#/home', 'home', 'Heute'],
  ['#/workout', 'dumbbell', 'Training'],
  ['#/progress', 'chart', 'Fortschritt'],
  ['#/history', 'calendar', 'Verlauf'],
  ['#/settings', 'settings', 'Mehr'],
];

// A view can replace the tabs with its own controls (the live workout does).
const bars = {};
export const barFor = (hash, fn) => { bars[hash] = fn; };

function renderTabbar(hash) {
  const bar = document.getElementById('tabbar');
  const custom = bars[hash]?.();
  bar.setAttribute('aria-label', custom ? 'Trainingssteuerung' : 'Navigation');
  if (custom) { bar.innerHTML = custom; return; }
  const section = hash.startsWith('#/split') || hash.startsWith('#/exercises') || hash.startsWith('#/bodyweight') ? '#/settings'
    : hash.startsWith('#/plan') ? '#/home' : hash.replace(/^(#\/[a-z]+).*/, '$1');
  bar.innerHTML = `<div class="tabbar-inner">${TABS.map(([h, ic, label]) => `
    <a class="tab ${section === h ? 'on' : ''}" href="${h}" aria-label="${label}">
      ${icon(ic, 24)}${section === h ? `<span>${label}</span>` : ''}
      ${h === '#/workout' && S.meta.activeWorkout ? '<i class="live"></i>' : ''}
    </a>`).join('')}</div>`;
}

export function bindEvents() {
  document.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const fn = ACT[el.dataset.act];
    if (!fn) return;
    e.preventDefault();
    try { await fn(el.dataset, el, e); } catch (err) { console.error(err); toast(err.message || 'Etwas ist schiefgelaufen'); }
  });
  document.addEventListener('input', (e) => {
    const el = e.target.closest('[data-input]');
    if (el) INPUT[el.dataset.input]?.(el.value, el.dataset, el);
  });
  document.addEventListener('change', async (e) => {
    const el = e.target.closest('[data-change]');
    if (!el) return;
    try { await CHANGE[el.dataset.change]?.(el.value, el.dataset, el); } catch (err) { console.error(err); toast(err.message); }
  });
  window.addEventListener('hashchange', () => { closeSheet(); render({ keepScroll: false }); window.scrollTo(0, 0); runPending(); });
}

// ---------- sheet basics ----------
ACT['sheet-close'] = () => { const c = sheet(); c?.onClose?.(); closeSheet(); };
ACT['sheet-ok'] = () => { const c = sheet(); closeSheet(); c?.resolve?.(true); };

// ---------- shared formatting ----------
export function setLabel(s, ex) {
  if (isBodyweight(ex)) return s.weight ? `+${fmtKg(s.weight)} kg × ${s.reps}` : `${s.reps} Wdh.`;
  return `${fmtKg(s.weight)} × ${s.reps}`;
}

/** Small " · R2" suffix for sets logged with reps in reserve. */
export const rirTag = (s) => (s?.rir != null ? ` · R${s.rir >= 3 ? '3+' : s.rir}` : '');

export const exMeta = (ex) =>
  [ex.muscles?.slice(0, 2).join(', '), ex.equipment, ex.perSide ? 'kg pro Hantel' : ''].filter(Boolean).join(' · ');

/** Menu rows that join an exercise with its neighbour or take it out again. `act` handles data-dir 1 / -1 / 0. */
export function supersetRows(list, i, act) {
  const row = (dir, text) => `<button class="li" data-act="${act}" data-ex="${list[i].key}" data-dir="${dir}">${icon('link', 20, 'faint')}<div class="grow li-title">${text}</div></button>`;
  const name = (k) => esc(exById(list[k].exerciseId)?.name || '');
  const next = i + 1 < list.length && !linkedNext(list, i), prev = !next && i > 0 && !linkedNext(list, i - 1);
  return (next ? row(1, `Supersatz mit ${name(i + 1)}`) : prev ? row(-1, `Supersatz mit ${name(i - 1)}`) : '')
    + (inSuperset(list, i) ? row(0, 'Supersatz lösen') : '');
}

// ---------- exercise picker ----------
function pickerList(q) {
  const query = q.trim().toLowerCase();
  const list = S.exercises
    .filter((e) => !e.archived && (!query || e.name.toLowerCase().includes(query) || e.muscles.some((m) => m.toLowerCase().includes(query))))
    .sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const exact = query && S.exercises.some((e) => e.name.toLowerCase() === query);
  return `${query && !exact ? `<div class="list mb8"><button class="li" data-act="picker-new">
      <span class="icon-btn filled accent">${icon('plus')}</span>
      <div class="grow"><div class="li-title">„${esc(q.trim())}“ anlegen</div><div class="li-sub">Neue Übung</div></div></button></div>` : ''}
    ${list.length ? `<div class="list">${list.map((e) => `
      <button class="li" data-act="picker-pick" data-id="${e.id}">
        <div class="grow"><div class="li-title">${esc(e.name)}</div><div class="li-sub">${esc(exMeta(e))}</div></div>
        ${icon('plus', 20, 'faint')}
      </button>`).join('')}</div>` : '<p class="muted center">Keine Übung gefunden.</p>'}`;
}

/** Open the exercise picker; onPick(exerciseId) is called with the choice. */
export function pickExercise(title, onPick) {
  openSheet(`<h2>${esc(title)}</h2><p class="sub">Suchen oder neue Übung anlegen.</p>
    <div class="search mb16">${icon('search', 18)}<input class="input" data-input="picker-q" placeholder="Übung oder Muskel" autocomplete="off"></div>
    <div id="picker-list">${pickerList('')}</div>`, { onPick, q: '' });
}
INPUT['picker-q'] = (v) => {
  const c = sheet(); if (!c) return;
  c.q = v;
  document.getElementById('picker-list').innerHTML = pickerList(v);
};
ACT['picker-pick'] = async (d) => { const c = sheet(); closeSheet(); await c.onPick(d.id); };
ACT['picker-new'] = () => {
  const c = sheet();
  editExerciseSheet(null, { name: c.q.trim(), onSaved: c.onPick });
};

// ---------- exercise editor sheet ----------
function exerciseForm(f, isNew) {
  return `<h2>${isNew ? 'Neue Übung' : 'Übung bearbeiten'}</h2><div class="mb16"></div>
    <div class="stack">
      <div class="field"><label>Name</label><input class="input" data-input="exf-name" value="${esc(f.name)}" placeholder="Hackenschmidt"></div>
      <div class="field"><label>Equipment</label><div class="chips">${EQUIPMENT.map((q) =>
        `<button class="chip ${f.equipment === q ? 'on' : ''}" data-act="exf-eq" data-v="${q}">${q}</button>`).join('')}</div></div>
      <div class="field"><label>Muskelgruppen (erste = Hauptmuskel)</label><div class="chips">${MUSCLES.map((m) => {
        const i = f.muscles.indexOf(m);
        return `<button class="chip ${i >= 0 ? 'on' : ''}" data-act="exf-mu" data-v="${m}">${i === 0 ? '★ ' : ''}${m}</button>`;
      }).join('')}</div></div>
      <div class="field"><label>Empfehlungen</label>
        <div class="grid3">
          <div><input class="input" inputmode="decimal" data-input="exf-inc" value="${esc(f.incStr)}" placeholder="${String(DEFAULT_STEP[f.equipment] || 2.5).replace('.', ',')}"><div class="small faint mt8">kg-Schritt</div></div>
          <div><input class="input" inputmode="numeric" data-input="exf-min" value="${esc(f.minStr)}" placeholder="${DEFAULT_MIN}"><div class="small faint mt8">Wdh. von</div></div>
          <div><input class="input" inputmode="numeric" data-input="exf-max" value="${esc(f.maxStr)}" placeholder="${DEFAULT_MAX}"><div class="small faint mt8">Wdh. bis</div></div>
        </div></div>
      <div class="row between card tight mt8"><div><div style="font-weight:600">Gewicht pro Hantel/Seite</div><div class="small muted">z. B. 22 kg = je Kurzhantel</div></div>
        <button class="toggle ${f.perSide ? 'on' : ''}" data-act="exf-side" aria-label="Pro Seite"></button></div>
      <p id="exf-err" class="small danger hidden"></p>
      <button class="btn primary block mt8" data-act="exf-save">Speichern</button>
      ${!isNew ? `<div class="grid2"><button class="btn ghost" data-act="exf-archive">${f.archived ? 'Wiederherstellen' : 'Archivieren'}</button>
        <button class="btn danger" data-act="exf-delete">Löschen</button></div>` : ''}
    </div>`;
}

export function editExerciseSheet(ex, { name = '', onSaved } = {}) {
  const str = (n) => (n == null ? '' : String(n).replace('.', ','));
  const f = ex ? { ...ex, muscles: [...ex.muscles] } : { name, equipment: 'Maschine', muscles: [], perSide: false };
  Object.assign(f, { incStr: str(ex?.increment), minStr: str(ex?.repMin), maxStr: str(ex?.repMax) });
  openSheet(exerciseForm(f, !ex), { form: f, ex, onSaved });
}
const refreshForm = () => { const c = sheet(); updateSheet(exerciseForm(c.form, !c.ex)); };
INPUT['exf-name'] = (v) => { sheet().form.name = v; };
INPUT['exf-inc'] = (v) => { sheet().form.incStr = v; };
INPUT['exf-min'] = (v) => { sheet().form.minStr = v; };
INPUT['exf-max'] = (v) => { sheet().form.maxStr = v; };
ACT['exf-eq'] = (d) => {
  const f = sheet().form; f.equipment = d.v;
  if (d.v === 'Kurzhantel') f.perSide = true;
  refreshForm();
};
ACT['exf-mu'] = (d) => {
  const f = sheet().form; const i = f.muscles.indexOf(d.v);
  if (i >= 0) f.muscles.splice(i, 1); else f.muscles.push(d.v);
  refreshForm();
};
ACT['exf-side'] = () => { const f = sheet().form; f.perSide = !f.perSide; refreshForm(); };
ACT['exf-save'] = async () => {
  const c = sheet(); const f = c.form;
  const err = document.getElementById('exf-err');
  const name = f.name.trim();
  const clash = name && exByName(name);
  if (!name || (clash && clash.id !== c.ex?.id)) {
    err.textContent = !name ? 'Gib einen Namen ein.' : 'Diese Übung gibt es schon.';
    err.classList.remove('hidden');
    return;
  }
  const parse = (v, int) => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) && n > 0 ? (int ? Math.round(n) : n) : null; };
  const increment = parse(f.incStr), repMin = parse(f.minStr, true), repMax = parse(f.maxStr, true);
  if (repMin && repMax && repMin > repMax) {
    err.textContent = 'Der Wdh.-Bereich ist ungültig (von > bis).';
    err.classList.remove('hidden');
    return;
  }
  const { incStr, minStr, maxStr, ...fields } = f;
  const ex = c.ex
    ? { ...c.ex, ...fields, name, increment, repMin, repMax }
    : newExercise({ ...fields, name, increment, repMin, repMax });
  await saveExercise(ex);
  closeSheet();
  toast(c.ex ? 'Übung gespeichert' : 'Übung angelegt');
  if (c.onSaved) await c.onSaved(ex.id); else render();
};
ACT['exf-archive'] = async () => {
  const c = sheet(); const ex = { ...c.ex, archived: !c.ex.archived };
  await saveExercise(ex); closeSheet(); toast(ex.archived ? 'Archiviert' : 'Wiederhergestellt'); render();
};
ACT['exf-delete'] = async () => {
  const c = sheet();
  if (exerciseHasSets(c.ex.id)) {
    toast('Hat schon Sätze im Verlauf – archiviere sie stattdessen.', { ms: 3500 });
    return;
  }
  await deleteExercise(c.ex.id);
  for (const sp of S.splits) {
    let changed = false;
    sp.days.forEach((d) => { const n = d.items.length; d.items = d.items.filter((i) => i.exerciseId !== c.ex.id); changed ||= n !== d.items.length; });
    if (changed) await saveSplit(sp);
  }
  closeSheet(); toast('Übung gelöscht'); render();
};

export { exById };
