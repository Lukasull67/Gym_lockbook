// Automatic backup into a private GitHub repository owned by the user.
//
// Every data change marks the backup as outdated; a moment later the whole
// logbook is committed as one JSON file, so GitHub keeps every older version.
// The access token lives only in this device's IndexedDB (meta `cloud`). It is
// never part of a backup file (see exportData).
//
// Safety rule: a backup written by another installation is never overwritten
// without asking. A fresh install therefore can't replace the real data.

import { onWrite } from './db.js';
import { S, setMeta, exportData, importData } from './store.js';
import { uid } from './util.js';

const API = 'https://api.github.com';
const FILE = 'gym-logbook.json';
const DELAY = 1500;

export const cloud = () => S.meta.cloud || null;
export class CloudError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

let notify = () => {};
let timer;
let running = null;
let changes = 0; // counts data changes, to notice edits made during an upload
export const isSyncing = () => !!running;

// ---------- GitHub ----------
async function request(cfg, path, { method = 'GET', body, raw = false } = {}) {
  let res;
  try {
    res = await fetch(`${API}/repos/${cfg.repo}${path}`, {
      method,
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new CloudError('offline', 'Keine Verbindung zu GitHub');
  }
  if (res.ok) return res.json();
  if (res.status === 401) throw new CloudError('auth', 'Der Schlüssel ist ungültig oder abgelaufen');
  if (res.status === 403 && res.headers.get('X-RateLimit-Remaining') !== '0') throw new CloudError('auth', 'Dem Schlüssel fehlt das Recht „Contents: Read and write“');
  if (res.status === 404) throw new CloudError('missing', 'Repo nicht gefunden oder der Schlüssel hat keinen Zugriff darauf');
  if (res.status === 409 || (res.status === 422 && method === 'PUT')) throw new CloudError('conflict', 'Auf GitHub liegt eine andere Sicherung');
  throw new CloudError('offline', `GitHub antwortet gerade nicht (${res.status})`);
}

const toBase64 = (text) => {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};

/** The stored backup as { sha, data }, or null if there is none yet. */
export async function fetchRemote(cfg = cloud()) {
  let info;
  try { info = await request(cfg, `/contents/${FILE}`); } catch (e) {
    if (e.code === 'missing') return null;
    throw e;
  }
  return { sha: info.sha, data: await request(cfg, `/contents/${FILE}`, { raw: true }) };
}

async function upload(cfg) {
  const data = { ...exportData(), device: cfg.device };
  const res = await request(cfg, `/contents/${FILE}`, {
    method: 'PUT',
    body: {
      message: `Sicherung: ${S.workouts.length} Trainings, ${S.sets.length} Sätze`,
      content: toBase64(JSON.stringify(data)),
      ...(cfg.sha ? { sha: cfg.sha } : {}),
    },
  });
  return res.content.sha;
}

// ---------- setup ----------
/**
 * Check access. Returns { cfg, remote } without changing anything; the caller
 * decides between adopt() and restore() if a backup already exists.
 */
export async function probe(repo, token) {
  const cfg = { repo, token, device: cloud()?.device || uid(), sha: null, lastAt: null, dirty: true, error: null };
  const info = await request(cfg, '');
  if (!info.private) throw new CloudError('public', 'Dieses Repo ist öffentlich. Stell es auf „Private“, sonst kann jeder deine Trainings sehen.');
  cfg.repo = info.full_name;
  return { cfg, remote: await fetchRemote(cfg) };
}

/** Use this device's data as the backup (an existing one stays in the history). */
export async function adopt(cfg, remote) {
  await setMeta('cloud', { ...cfg, sha: remote?.sha || null, dirty: true, error: null });
  return sync();
}

/** Replace this device's data with the stored backup. */
export async function restore(cfg, remote) {
  clearTimeout(timer);
  await running;
  await importData(remote.data, {
    ...cfg, sha: remote.sha, lastAt: remote.data.exportedAt || new Date().toISOString(), dirty: false, error: null,
  });
  clearTimeout(timer);
  notify();
}

export const disconnect = async () => { clearTimeout(timer); await running; await setMeta('cloud', null); };

// ---------- sync ----------
/** Upload if something changed. Resolves to true when the backup is current. */
export function sync() {
  clearTimeout(timer);
  running ||= run().finally(() => { running = null; notify(); });
  return running;
}

async function run() {
  for (let attempt = 0; attempt < 4; attempt++) {
    const cfg = cloud();
    if (!cfg) return false;
    if (!cfg.dirty) return true;
    const before = changes;
    try {
      const sha = await upload(cfg);
      const current = changes === before;
      await setMeta('cloud', { ...cfg, sha, lastAt: new Date().toISOString(), dirty: !current, error: null });
      if (current) return true;
    } catch (e) {
      if (e.code === 'conflict') {
        let remote;
        try { remote = await fetchRemote(cfg); } catch { remote = undefined; }
        // file was removed on GitHub: create it again
        if (remote === null && cfg.sha) { await setMeta('cloud', { ...cfg, sha: null }); continue; }
        if (remote?.data.device === cfg.device) {
          // our own upload whose answer got lost (app closed too early) is no conflict
          if (remote.sha !== cfg.sha) { await setMeta('cloud', { ...cfg, sha: remote.sha }); continue; }
          e.code = 'offline'; // GitHub was busy, try again later
        }
        if (remote === undefined) e.code = 'offline';
      }
      await setMeta('cloud', { ...cfg, dirty: true, error: { code: e.code || 'offline', message: e.message } });
      return false;
    }
  }
  return !cloud()?.dirty;
}

const IGNORED_META = ['cloud', 'activeWorkout', 'lastBackupAt', 'installedAt', 'seeded'];

/** Start watching for changes. `onChange` runs whenever the status changes. */
export function initCloud(onChange) {
  notify = onChange;
  onWrite((store, value) => {
    if (store === 'meta' && IGNORED_META.includes(value?.key)) return;
    changes++;
    const cfg = cloud();
    if (!cfg) return;
    if (!cfg.dirty) setMeta('cloud', { ...cfg, dirty: true });
    clearTimeout(timer);
    timer = setTimeout(sync, DELAY);
  });
  // catch up on whatever could not be uploaded earlier
  const retry = () => { if (cloud()?.dirty && cloud().error?.code !== 'conflict') sync(); };
  window.addEventListener('online', retry);
  document.addEventListener('visibilitychange', retry);
  retry();
}
