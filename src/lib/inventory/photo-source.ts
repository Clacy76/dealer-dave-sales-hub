import { parseCSV, sha256 } from './csv';
import { diagnosePhotoCell } from './photo-csv';
import { canonicalDealerSyncPhoto } from './photo-transfer';

type Vehicle = { id: string; vin: string | null; stock_number: string | null; status: string };
const normalize = (value: string | null | undefined) => (value ?? '').trim().toUpperCase();

/** Photo-only source proof. No inventory mutation; unmatched rows stay in reconciliation. */
export async function verifyPhotoSource(text: string, expectedHeaders: string[], existing: Vehicle[]) {
  const [headers, ...rows] = parseCSV(text);
  if (!headers || JSON.stringify(headers) !== JSON.stringify(expectedHeaders) || new Set(headers).size !== headers.length) throw new Error('Saved headers do not match received bytes');
  const dealer = headers.indexOf('DealerId'), vinIndex = headers.indexOf('VIN'), stockIndex = headers.indexOf('Stock #'), photos = headers.indexOf('Photo Url List');
  if ([dealer, vinIndex, stockIndex, photos].some(i => i < 0) || rows.length < 3 || rows.length > 5000) throw new Error('Required source fields missing');
  const seenVin = new Set<string>(), seenStock = new Set<string>();
  const photoItems: { vehicleId: string; vin: string; stock: string; sourceHash: string; ordinal: number }[] = [];
  const unmatchedRows: { vin: string; stock: string; reason: 'no_saved_car' | 'saved_car_not_available' }[] = [];
  let unmatched = 0, matched = 0, urlCount = 0;
  for (const row of rows) {
    const vin = normalize(row[vinIndex]), stock = normalize(row[stockIndex]);
    if (row.length !== headers.length || row[dealer]?.trim() !== 'HiLineMotors' || !/^[A-HJ-NPR-Z0-9]{17}$/.test(vin) || !stock || seenVin.has(vin) || seenStock.has(stock)) throw new Error('Invalid or duplicate source identity');
    seenVin.add(vin); seenStock.add(stock);
    const byVin = existing.filter(v => normalize(v.vin) === vin), byStock = existing.filter(v => normalize(v.stock_number) === stock);
    if (byVin.length > 1 || byStock.length > 1 || (byVin[0] && byStock[0] && byVin[0].id !== byStock[0].id)) throw new Error('Conflicting source identity');
    const vehicle = byVin[0] ?? byStock[0];
    const urls = [...new Set(diagnosePhotoCell(row[photos] ?? '').tokens.map(canonicalDealerSyncPhoto))];
    if (urls.length > 100) throw new Error('Per-vehicle photo capacity exceeded');
    urlCount += urls.length;
    if (!vehicle || vehicle.status !== 'available') { unmatched++; unmatchedRows.push({ vin, stock, reason: vehicle ? 'saved_car_not_available' : 'no_saved_car' }); continue; }
    if (normalize(vehicle.vin) !== vin || normalize(vehicle.stock_number) !== stock) throw new Error('VIN and stock must both match');
    matched++;
    for (const [ordinal, url] of urls.entries()) photoItems.push({ vehicleId: vehicle.id, vin, stock, sourceHash: await sha256(url), ordinal });
  }
  const absentCars = existing.filter(v => v.status === 'available' && !seenVin.has(normalize(v.vin)));
  const absent = absentCars.length;
  const absentRows = absentCars.slice(0, 200).map(v => ({ vin: normalize(v.vin), stock: normalize(v.stock_number) }));
  return { photoIdentityVerified: true, photoItems, unmatchedRows, absentRows, rows: rows.length, matched, unmatched, absent, urlCount };
}