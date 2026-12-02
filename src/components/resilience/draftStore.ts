"use client";
/**
 * The local draft store (design "Drafts, retry and idempotency", R5.13, E-4). A tiny key-value
 * store in IndexedDB on this device. A form writes its unsaved values here on every change and
 * removes them once the server has saved them, so a reload, a dropped connection or a sign-in in
 * the middle never loses typed text. Every call fails quietly: without IndexedDB (for example a
 * private window), the form still saves to the server, just without the local copy.
 */
const DB = "resilience-drafts";
const STORE = "drafts";

function open(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest,
): Promise<T | null> {
  const db = await open();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const req = action(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  }).finally(() => db.close()) as Promise<T | null>;
}

export const readDraft = <T>(key: string) =>
  run<T>("readonly", (s) => s.get(key));
export const writeDraft = (key: string, value: unknown) =>
  run("readwrite", (s) => s.put(value, key));
export const removeDraft = (key: string) =>
  run("readwrite", (s) => s.delete(key));
/** Removes every draft on this device. Called at sign-out so the next person never sees them. */
export const clearAllDrafts = () => run("readwrite", (s) => s.clear());
