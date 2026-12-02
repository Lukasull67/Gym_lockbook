// Entry point: load data, register views, start router and service worker.

import { load } from './store.js';
import { render, bindEvents, ui } from './core.js';
import './views/workout.js';
import './views/progress.js';
import './views/settings.js';
import './views/plan.js';

async function start() {
  try {
    await load();
  } catch (err) {
    console.error(err);
    document.getElementById('app').innerHTML =
      `<div class="empty"><h3>Daten konnten nicht geladen werden</h3>${String(err.message || err)}</div>`;
    return;
  }
  bindEvents();
  render({ keepScroll: false });

  // Ask the browser to keep our data even under storage pressure.
  try { ui.persisted = await navigator.storage?.persist?.(); } catch { /* not supported */ }

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW', e));
  }
}

start();
