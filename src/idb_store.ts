import { Preferences } from '@capacitor/preferences';

const DB_NAME = 'pharmacare_pro_mobile_v1';
const DB_VERSION = 1;
const STORE_NAME = 'kv';

let _dbPromise: Promise<IDBDatabase> | null = null;

function openIDB(): Promise<IDBDatabase> {
  if (_dbPromise) return _dbPromise;
  _dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
  return _dbPromise;
}

export async function idbGet<T = unknown>(key: string): Promise<T | null> {
  try {
    const db = await openIDB();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await openIDB();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB write failed'));
  });
}

export async function idbDel(key: string): Promise<void> {
  try {
    const db = await openIDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {}
}

export async function prefGet(key: string): Promise<string> {
  try {
    const res = await Preferences.get({ key });
    if (res && res.value) return res.value;
  } catch {}
  try {
    const v = await idbGet<string>('pref_' + key);
    if (v) return v;
  } catch {}
  try {
    return localStorage.getItem('pc_pref_' + key) || '';
  } catch {
    return '';
  }
}

export async function prefSet(key: string, value: string): Promise<void> {
  try {
    await Preferences.set({ key, value });
  } catch {}
  try {
    await idbSet('pref_' + key, value);
  } catch {}
  try {
    localStorage.setItem('pc_pref_' + key, value);
  } catch {}
}
