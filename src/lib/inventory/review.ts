import type { ValidRow, RowError } from "./csv";

export type InventoryIdentity = { vin: string | null; stock_number: string | null; price: number | string | null; status: string };
const key = (value: string | number | null | undefined) => String(value ?? "").trim().toUpperCase();

/** Review facts only; database commit remains the authority for writes. */
export function inventoryDiff(rows: ValidRow[], existing: InventoryIdentity[]) {
  const byVin = new Map(existing.filter(v => v.vin).map(v => [key(v.vin), v]));
  const byStock = new Map(existing.filter(v => v.stock_number).map(v => [key(v.stock_number), v]));
  const seenVin = new Set<string>(), seenStock = new Set<string>();
  const matched = new Set<InventoryIdentity>();
  let adds = 0, priceChanges = 0, statusChanges = 0, same = 0, conflicts = 0;
  for (const { data } of rows) {
    const vin = key(data.vin), stock = key(data.stock_number);
    const a = vin ? byVin.get(vin) : undefined, b = stock ? byStock.get(stock) : undefined;
    // Even conflicting/duplicate rows must not make a present car look missing.
    if (a) matched.add(a);
    if (b) matched.add(b);
    const duplicate = (vin && seenVin.has(vin)) || (stock && seenStock.has(stock));
    if (vin) seenVin.add(vin);
    if (stock) seenStock.add(stock);
    if (duplicate || (a && b && a !== b) || (!a && b && vin && b.vin && vin !== key(b.vin))) { conflicts++; continue; }
    const vehicle = a ?? b;
    if (!vehicle) { adds++; continue; }
    const priceChanged = data.price !== undefined && (vehicle.price === null || Number(data.price) !== Number(vehicle.price));
    const statusChanged = data.status !== undefined && data.status !== vehicle.status;
    if (priceChanged) priceChanges++;
    if (statusChanged) statusChanges++;
    if (!priceChanged && !statusChanged) same++;
  }
  return { adds, priceChanges, statusChanges, same, conflicts, notInFeed: existing.length - matched.size };
}

/** Exact existing records absent from a validated snapshot. Callers decide whether/how to archive; this never writes. */
export function absentInventoryVehicles<T extends InventoryIdentity>(rows: ValidRow[], existing: readonly T[]): T[] {
  const seenVin = new Set<string>(), seenStock = new Set<string>();
  for (const { data } of rows) {
    const vin = key(data.vin), stock = key(data.stock_number);
    if (vin) seenVin.add(vin);
    if (stock) seenStock.add(stock);
  }
  return existing.filter(vehicle => {
    const vin = key(vehicle.vin), stock = key(vehicle.stock_number);
    return !(vin && seenVin.has(vin)) && !(stock && seenStock.has(stock));
  });
}

/** Provider dealer ID is not a QR external ID. Reject mixed-rooftop files before commit. */
export function dealerScopeErrors(headers: string[], rows: string[][], expected: string): RowError[] {
  const index = headers.findIndex(h => /^(dealer[\s_-]*id|dealership[\s_-]*id)$/i.test(h.trim()));
  if (index < 0) return [];
  return rows.flatMap((row, i) => row[index]?.trim() === expected ? [] : [{ row: i + 2, field: "dealer_id", message: `Dealer ID must be ${expected}; this file includes another or missing dealership ID.` }]);
}

export function photoColumns(headers: string[]) {
  return headers.filter(h => /^(photos?|images?|photo[\s_-]*urls?(?:[\s_-]*list)?|image[\s_-]*urls?|picture[\s_-]*urls?)$/i.test(h.trim()));
}