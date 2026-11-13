import type { Inspection } from './inspection';
/** Principal-partitioned IndexedDB storage on this device only (no cloud copy, no dealer access). */
const DB = 'dealeriq-consumer-inspections', STORE = 'inspections';
const dbName = (principal: string | null) => `${DB}.${principal ?? 'guest'}`;
function open(principal: string | null): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') { rej(new Error('Device storage is unavailable in this browser.')); return; }
    const r = indexedDB.open(dbName(principal), 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(STORE, { keyPath: 'id' }); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error ?? new Error('Storage failed'));
  });
}
function tx<T>(principal: string | null, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open(principal).then(db => new Promise<T>((res, rej) => {
    const t = db.transaction(STORE, mode); const req = fn(t.objectStore(STORE));
    t.oncomplete = () => { db.close(); res(req.result); }; t.onerror = t.onabort = () => { db.close(); rej(t.error ?? new Error('Storage failed — device may be full.')); };
  }));
}
export const listInspections = (p: string | null) => tx<Inspection[]>(p, 'readonly', s => s.getAll() as IDBRequest<Inspection[]>).then(r => r.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
export const saveInspection = (p: string | null, i: Inspection) => tx(p, 'readwrite', s => s.put(i)).then(() => undefined);
export const deleteInspection = (p: string | null, id: string) => tx(p, 'readwrite', s => s.delete(id)).then(() => undefined);
export const deleteAllInspections = (p: string | null) => tx(p, 'readwrite', s => s.clear()).then(() => undefined);
