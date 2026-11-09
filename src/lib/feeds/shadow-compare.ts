/** Offline comparison only. No imports, fetch, storage or mutation capabilities. */
export type ShadowVehicle = { dealership: string; vin: string; stock: string; price: number | null; status: string; photos: string[] };
export type ShadowSnapshot = { dealership: string; complete: boolean; vehicles: ShadowVehicle[] };
export function compareShadow(legacy: ShadowSnapshot, shadow: ShadowSnapshot) {
  if (!legacy.dealership || legacy.dealership !== shadow.dealership) throw new Error("Separate dealer snapshots cannot be compared");
  function index(snapshot: ShadowSnapshot) {
    const vins = new Map<string, ShadowVehicle>();
    const stocks = new Set<string>();
    for (const vehicle of snapshot.vehicles) {
      if (vehicle.dealership !== snapshot.dealership) throw new Error("Cross-tenant row rejected");
      const vin = vehicle.vin.trim().toUpperCase();
      const stock = vehicle.stock.trim().toUpperCase();
      if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin) || !stock || /DEMO|TEST|SYNTHETIC/i.test(stock)) throw new Error("Real VIN and non-demo stock required");
      if (vins.has(vin) || stocks.has(stock)) throw new Error("Duplicate VIN or stock requires reconciliation");
      if (vehicle.price !== null && (!Number.isFinite(vehicle.price) || vehicle.price < 0)) throw new Error("Invalid price");
      if (!Array.isArray(vehicle.photos) || vehicle.photos.some(p=>typeof p!=="string")) throw new Error("Invalid photo list");
      vins.set(vin, { ...vehicle, vin, stock }); stocks.add(stock);
    }
    return vins;
  }
  const a = index(legacy), b = index(shadow);
  // Compare stable image paths, not temporary signed query parameters. Never return URLs or credentials.
  function photoKeys(photos: string[]) {
    return photos.map(value => {
      try { const url = new URL(value); return `${url.origin}${url.pathname}`; }
      catch { throw new Error("Invalid photo URL"); }
    }).sort();
  }
  const differences: {vin: string; fields: string[]}[] = [];
  const missing: string[] = [], extra: string[] = [];
  for (const [vin, row] of a) {
    const target = b.get(vin);
    if (!target) { missing.push(vin); continue; }
    const fields = (["stock", "price", "status"] as const).filter(field=>row[field]!==target[field]) as string[];
    if (JSON.stringify(photoKeys(row.photos)) !== JSON.stringify(photoKeys(target.photos))) fields.push("photos");
    if (fields.length) differences.push({vin,fields});
  }
  for (const vin of b.keys()) if (!a.has(vin)) extra.push(vin);
  return {
    decision: legacy.complete && shadow.complete && !differences.length && !missing.length && !extra.length ? "MATCH_NOT_LAUNCH_APPROVAL" : "HOLD",
    legacyCount:a.size, shadowCount:b.size, differences, missing, extra,
    legacyMissingPhotos:legacy.vehicles.filter(v=>!v.photos.length).length,
    shadowMissingPhotos:shadow.vehicles.filter(v=>!v.photos.length).length,
    complete:legacy.complete && shadow.complete,
  };
}