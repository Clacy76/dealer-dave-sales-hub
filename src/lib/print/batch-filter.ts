// Pure make/model filtering + ordering for sticker batches.
import { isPublicStickerVehicle, matchesStickerQueue, type StickerFilter, type StickerState } from './sticker-queue';
export type BatchVehicle = { id: string; make?: string | null; model?: string | null; stock_number?: string | null };
export const normKey = (s?: string | null) => (s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
const label = (s?: string | null) => (s ?? '').trim().replace(/\s+/g, ' ');
const cmp = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

/** Unique options keyed by normalized value; label is the most common spelling. */
function options(values: (string | null | undefined)[]) {
  const m = new Map<string, Map<string, number>>();
  for (const v of values) { const k = normKey(v); if (!k) continue; const s = m.get(k) ?? new Map(); s.set(label(v), (s.get(label(v)) ?? 0) + 1); m.set(k, s); }
  return [...m].map(([value, s]) => ({ value, label: [...s].sort((a, b) => b[1] - a[1] || cmp(a[0], b[0]))[0]?.[0] ?? value })).sort((a, b) => cmp(a.label, b.label));
}
export const makeOptions = (vs: readonly BatchVehicle[]) => options(vs.map(v => v.make));
export const modelOptions = (vs: readonly BatchVehicle[], make: string) => make ? options(vs.filter(v => normKey(v.make) === make).map(v => v.model)) : [];
export function sortBatch<T extends BatchVehicle>(vs: readonly T[]): T[] {
  return [...vs].sort((a, b) => cmp(normKey(a.make), normKey(b.make)) || cmp(normKey(a.model), normKey(b.model)) || cmp(label(a.stock_number), label(b.stock_number)) || cmp(a.id, b.id));
}
export function filterBatch<T extends BatchVehicle>(vs: readonly T[], f: { make: string; model: string; search?: string; text?: (v: T) => string }): T[] {
  const q = (f.search ?? '').trim().toLowerCase();
  return sortBatch(vs.filter(v => (!f.make || normKey(v.make) === f.make) && (!f.model || normKey(v.model) === f.model) && (!q || (f.text ? f.text(v) : `${v.make} ${v.model} ${v.stock_number}`).toLowerCase().includes(q))));
}
/** Keep only ids that are still in the matching set, in batch order. */
export const constrainSelection = (matching: readonly BatchVehicle[], selected: readonly string[]) => { const s = new Set(selected); return matching.filter(v => s.has(v.id)).map(v => v.id); };

/** Selection is not customer-display approval or permission to export a production QR. */
export function stickerPickerVehicles<T extends BatchVehicle & {status:string;public_visible:boolean}>(vehicles:readonly T[], queue:readonly StickerState[], filter:StickerFilter):T[] {
  if (filter === 'all') return [...vehicles];
  return vehicles.filter(v => isPublicStickerVehicle(v) && matchesStickerQueue(queue.find(q => q.vehicle_id === v.id), filter));
}
