import { parseCSV } from '@/lib/inventory/csv';

export type LineCategory = 'manufacturer_option' | 'dealer_accessory' | 'dealer_fee';
export type LineItem = { category: LineCategory; description: string; price: number | null };
export const CATEGORY_LABELS: Record<LineCategory, string> = {
  manufacturer_option: 'Manufacturer-installed equipment',
  dealer_accessory: 'Dealer-installed accessory',
  dealer_fee: 'Dealer fee / service',
};

export type Totals = {
  manufacturer: LineItem[];
  dealer: LineItem[];
  dealerTotal: number | null; // null when any dealer line has no price
  missingDealerPrices: number;
  msrp: number | null;
  msrpPlusDealer: number | null; // only when MSRP and every dealer price are supplied
  sellingPrice: number | null; // as supplied, never computed
};

const cents = (n: number) => Math.round(n * 100);
const num = (v: unknown): number | null => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

/** Manufacturer equipment is listed but never added to totals (MSRP is used as supplied). */
export function addendumTotals(items: LineItem[], msrp: unknown, sellingPrice: unknown): Totals {
  const manufacturer = items.filter((i) => i.category === 'manufacturer_option');
  const dealer = items.filter((i) => i.category !== 'manufacturer_option');
  const missing = dealer.filter((i) => num(i.price) === null).length;
  const dealerCents = dealer.reduce((s, i) => s + cents(num(i.price) ?? 0), 0);
  const dealerTotal = missing ? null : dealerCents / 100;
  const m = num(msrp);
  return {
    manufacturer, dealer, dealerTotal, missingDealerPrices: missing, msrp: m,
    msrpPlusDealer: m !== null && dealerTotal !== null ? (cents(m) + dealerCents) / 100 : null,
    sellingPrice: num(sellingPrice),
  };
}

const CAT_ALIASES: Record<string, LineCategory> = {
  manufacturer: 'manufacturer_option', factory: 'manufacturer_option', oem: 'manufacturer_option', manufacturer_option: 'manufacturer_option', 'factory option': 'manufacturer_option',
  dealer: 'dealer_accessory', accessory: 'dealer_accessory', dealer_accessory: 'dealer_accessory', 'dealer accessory': 'dealer_accessory', 'dealer installed': 'dealer_accessory',
  fee: 'dealer_fee', dealer_fee: 'dealer_fee', 'dealer fee': 'dealer_fee', service: 'dealer_fee',
};

export type AddendumRow = { vehicle_id: string; category: LineCategory; description: string; price: number | null; row: number };
export type AddendumError = { row: number; message: string };

/** Parse a line-item CSV: vin or stock_number, category, description, price (blank = not provided). */
export function parseAddendumCSV(text: string, vehicles: { id: string; vin: string | null; stock_number: string | null }[]) {
  const rows = parseCSV(text).filter((r) => r.some((c) => c.trim()));
  const errors: AddendumError[] = [];
  const valid: AddendumRow[] = [];
  if (rows.length < 2) return { valid, errors: [{ row: 1, message: 'File has no line-item rows.' }] };
  const head = (rows[0] ?? []).map((h) => h.trim().toLowerCase().replace(/[#_]/g, ' ').replace(/\s+/g, ' ').trim());
  const col = (...names: string[]) => head.findIndex((h) => names.includes(h));
  const iv = col('vin'), is = col('stock', 'stock number', 'stock no'), ic = col('category', 'type', 'kind'), id = col('description', 'item', 'option', 'line item'), ip = col('price', 'amount', 'cost');
  if ((iv < 0 && is < 0) || ic < 0 || id < 0 || ip < 0) return { valid, errors: [{ row: 1, message: 'Required columns: vin or stock_number, category, description, price.' }] };
  const byVin = new Map(vehicles.filter((v) => v.vin).map((v) => [v.vin!.toUpperCase(), v.id]));
  const byStock = new Map<string, string[]>();
  for (const v of vehicles) if (v.stock_number) byStock.set(v.stock_number.toUpperCase(), [...(byStock.get(v.stock_number.toUpperCase()) ?? []), v.id]);
  rows.slice(1).forEach((r, i) => {
    const row = i + 2;
    const vin = (r[iv] ?? '').trim().toUpperCase(), stock = (r[is] ?? '').trim().toUpperCase();
    let vehicle = vin ? byVin.get(vin) : undefined;
    if (!vehicle && stock) { const m = byStock.get(stock) ?? []; if (m.length > 1) { errors.push({ row, message: `Stock ${stock} matches several vehicles; use VIN.` }); return; } vehicle = m[0]; }
    if (!vehicle) { errors.push({ row, message: `No saved vehicle matches ${vin || stock || '(blank)'}.` }); return; }
    const category = CAT_ALIASES[(r[ic] ?? '').trim().toLowerCase()];
    if (!category) { errors.push({ row, message: 'Category must be manufacturer, dealer accessory or dealer fee.' }); return; }
    const description = (r[id] ?? '').trim();
    if (!description || description.length > 200) { errors.push({ row, message: 'Description is required (max 200 characters).' }); return; }
    const raw = (r[ip] ?? '').trim().replace(/[$,]/g, '');
    let price: number | null = null;
    if (raw) { const n = Number(raw); if (!Number.isFinite(n) || n < 0 || n >= 1_000_000) { errors.push({ row, message: `Invalid price "${r[ip]}".` }); return; } price = Math.round(n * 100) / 100; }
    valid.push({ vehicle_id: vehicle, category, description, price, row });
  });
  return { valid, errors };
}
