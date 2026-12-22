// Minimal promise wrapper around IndexedDB.
// Stores: exercises, splits, workouts, sets, bodyweight, meta, plans.

const DB_NAME = 'gym-logbook';
const DB_VERSION = 2;

let dbPromise;

// told about every change, so the automatic backup knows when to run
let listener = () => {};
export const onWrite = (fn) => { listener = fn; };

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('exercises')) db.createObjectStore('exercises', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('splits')) db.createObjectStore('splits', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('workouts')) {
        const s = db.createObjectStore('workouts', { keyPath: 'id' });
        s.createIndex('date', 'date');
      }
      if (!db.objectStoreNames.contains('sets')) {
        const s = db.createObjectStore('sets', { keyPath: 'id' });
        s.createIndex('workoutId', 'workoutId');
        s.createIndex('exerciseId', 'exerciseId');
      }
      if (!db.objectStoreNames.contains('bodyweight')) {
        const s = db.createObjectStore('bodyweight', { keyPath: 'id' });
        s.createIndex('date', 'date');
      }
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
      // v2: planned workouts
      if (!db.objectStoreNames.contains('plans')) db.createObjectStore('plans', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function done(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function reqP(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getAll(store) {
  const db = await openDB();
  return reqP(db.transaction(store).objectStore(store).getAll());
}

export async function put(store, value) {
  const db = await openDB();
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).put(value);
  await done(tx);
  listener(store, value);
}

export async function putMany(store, values) {
  const db = await openDB();
  const tx = db.transaction(store, 'readwrite');
  const os = tx.objectStore(store);
  values.forEach((v) => os.put(v));
  await done(tx);
  listener(store);
}

export async function del(store, key) {
  const db = await openDB();
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).delete(key);
  await done(tx);
  listener(store);
}

export async function deleteByIndex(store, index, value) {
  const db = await openDB();
  const tx = db.transaction(store, 'readwrite');
  const os = tx.objectStore(store);
  const keys = await reqP(os.index(index).getAllKeys(value));
  keys.forEach((k) => os.delete(k));
  await done(tx);
  listener(store);
}

/** Replace every store's contents in one transaction (used by backup import). */
export async function replaceAll(data) {
  const db = await openDB();
  const names = ['exercises', 'splits', 'workouts', 'sets', 'bodyweight', 'meta', 'plans'];
  const tx = db.transaction(names, 'readwrite');
  for (const n of names) {
    const os = tx.objectStore(n);
    os.clear();
    (data[n] || []).forEach((v) => os.put(v));
  }
  await done(tx);
}
