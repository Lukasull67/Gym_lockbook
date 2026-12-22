// The sheet for the light week: what it does, start, end.

import { S } from '../store.js';
import { esc, fmtDate } from '../util.js';
import { openSheet, closeSheet, toast } from '../ui.js';
import { ACT, render } from '../core.js';
import { deload, isLight, startDeload, endDeload, snoozeDeload } from '../deload.js';

const untilText = () => { const [y, m, d] = deload().until.split('-').map(Number); return fmtDate(new Date(y, m - 1, d), { weekday: 'long', day: 'numeric', month: 'long' }); };
export const deloadStatus = () => (isLight() ? `Läuft bis ${untilText()}` : 'Weniger Gewicht und Sätze, um dich zu erholen');

ACT['deload-open'] = (d) => {
  if (isLight()) {
    openSheet(`<h2>Leichte Woche</h2><p class="sub">Läuft bis einschließlich ${esc(untilText())}. Danach geht es mit deinen normalen Zielen weiter.</p>
      <div class="stack"><button class="btn primary block" data-act="sheet-close">Weiter so</button>
        <button class="btn block ghost" data-act="deload-end">Jetzt beenden</button></div>`);
    return;
  }
  openSheet(`<h2>Leichte Woche</h2>
    <p class="sub">Wenn du feststeckst oder müde bist, hilft oft eine Woche mit weniger Belastung. Danach geht es meist wieder voran.</p>
    <div class="card"><div class="kv"><span class="muted">Dauer</span><span>7 Tage ab heute</span></div>
      <div class="kv"><span class="muted">Gewicht</span><span>etwa 10 % weniger</span></div>
      <div class="kv"><span class="muted">Sätze</span><span>halb so viele</span></div>
      <div class="kv"><span class="muted">Dein Kraftniveau</span><span>bleibt gespeichert</span></div></div>
    <div class="stack mt16"><button class="btn primary block" data-act="deload-start">Leichte Woche starten</button>
      ${d.from === 'home' ? '<button class="btn block ghost" data-act="deload-snooze">In 2 Wochen wieder fragen</button>' : ''}</div>
    ${S.meta.activeWorkout ? '<p class="small faint mt8">Dein laufendes Training bleibt unverändert.</p>' : ''}`);
};
const done = (text) => { closeSheet(); render(); toast(text); };
ACT['deload-start'] = async () => { await startDeload(); done('Leichte Woche gestartet'); };
ACT['deload-end'] = async () => { await endDeload(); done('Leichte Woche beendet'); };
ACT['deload-snooze'] = async () => { await snoozeDeload(); done('Ich frage später wieder'); };
