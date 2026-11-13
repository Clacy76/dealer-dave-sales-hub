import type { TradeDraft } from './trade-in';
/** Trade-in drafts: principal-partitioned IndexedDB storage on this device only (no cloud copy, no dealer access). */
const DB = 'dealeriq-consumer-tradeins', STORE = 'drafts';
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
export const listTrades = (p: string | null) => tx<TradeDraft[]>(p, 'readonly', s => s.getAll() as IDBRequest<TradeDraft[]>).then(r => r.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
export const saveTrade = (p: string | null, d: TradeDraft) => tx(p, 'readwrite', s => s.put(d)).then(() => undefined);
export const deleteTrade = (p: string | null, id: string) => tx(p, 'readwrite', s => s.delete(id)).then(() => undefined);
