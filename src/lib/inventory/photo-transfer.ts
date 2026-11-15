import { autoMap, parseCSV, sha256, validateRows } from "./csv";
import { diagnosePhotoCell, HILINE_PHOTO_DEALERSHIP, photoCsvHeaders } from "./photo-csv";
import { safeFeedUrl } from "../feeds/security";

export const DEALERSYNC_PHOTO_HOST = "images.dealersync.com";
export const PHOTO_TRANSFER_LIMITS = { perVehicle: 100, batch: 6, bytes: 10 * 1024 * 1024, pixels: 24_000_000, timeoutSeconds: 20 } as const;
// Rights confirmed; secure source access, isolated durable validation and deployment remain required.
export const PRIVATE_PHOTO_IMPORT_ENABLED = false;
type Identity = { id: string; dealership_id: string; vin: string | null; stock_number: string | null };

export function canonicalDealerSyncPhoto(raw: string) {
  if (raw.length > 2048 || /\s/.test(raw)) throw new Error("Invalid photo URL syntax.");
  const url = safeFeedUrl(raw);
  if (!url || url.hostname !== DEALERSYNC_PHOTO_HOST || url.hash) throw new Error("Only explicit HTTPS images.dealersync.com photo URLs are accepted.");
  return url.href;
}

/** Owner-local manifest. Contains private source URLs; never log or send it to a service from this function. */
export async function preparePhotoTransfer(text: string, columns: string[], existing: Identity[], dealershipId: string) {
  if (dealershipId !== HILINE_PHOTO_DEALERSHIP) throw new Error("HiLine-only photo transfer.");
  const headers = photoCsvHeaders(text);
  if (!columns.length || columns.some(c => !headers.includes(c)) || new Set(headers).size !== headers.length) throw new Error("Select actual unique photo headers.");
  const body = parseCSV(text).slice(1);
  if (body.some(row => row.length !== headers.length)) throw new Error("Incomplete CSV row; transfer blocked.");
  const dealerIndex = headers.findIndex(h => /^dealer[\s_-]*id$/i.test(h.trim()));
  if (!body.length || body.length > 5000 || dealerIndex < 0 || body.some(r => r[dealerIndex]?.trim() !== "HiLineMotors")) throw new Error("Exact HiLineMotors DealerID required on every row.");
  const mapping = autoMap(headers);
  const validated = validateRows(body, { ...(mapping.vin !== undefined ? { vin: mapping.vin } : {}), ...(mapping.stock_number !== undefined ? { stock_number: mapping.stock_number } : {}) });
  if (validated.errors.length || validated.duplicates.length) throw new Error("Unique valid VIN/stock identities required.");
  const normalize = (s: unknown) => String(s ?? "").trim().toUpperCase();
  const scoped = existing.filter(v => v.dealership_id === dealershipId);
  const items: { vehicleId: string; sourceUrl: string; sourceHash: string; ordinal: number }[] = [];
  for (const row of validated.valid) {
    const vin = normalize(row.data.vin), stock = normalize(row.data.stock_number);
    const a = vin ? scoped.filter(v => normalize(v.vin) === vin) : [];
    const b = stock ? scoped.filter(v => normalize(v.stock_number) === stock) : [];
    if (a.length > 1 || b.length > 1 || (a[0] && b[0] && a[0].id !== b[0].id) || (a[0]?.stock_number && stock && normalize(a[0].stock_number) !== stock) || (!a[0] && b[0]?.vin && vin && normalize(b[0].vin) !== vin)) throw new Error("Vehicle identity conflict; transfer blocked.");
    const vehicle = a[0] ?? b[0];
    if (!vehicle) throw new Error("Unmatched vehicle; transfer blocked.");
    const cells = body[row.row_number - 2] ?? [];
    const urls = [...new Set(columns.flatMap(c => diagnosePhotoCell(cells[headers.indexOf(c)] ?? "").tokens).map(canonicalDealerSyncPhoto))];
    if (urls.length > PHOTO_TRANSFER_LIMITS.perVehicle) throw new Error("More than 100 photos for one vehicle; review required, nothing silently truncated.");
    for (const [ordinal, sourceUrl] of urls.entries()) items.push({ vehicleId: vehicle.id, sourceUrl, sourceHash: await sha256(sourceUrl), ordinal });
  }
  return { version: 1, dealershipId, providerDealerId: "HiLineMotors", host: DEALERSYNC_PHOTO_HOST, csvHash: await sha256(text), columns, vehicleCount: validated.valid.length, itemCount: items.length, batchSize: PHOTO_TRANSFER_LIMITS.batch, items };
}

export const DEALERSYNC_PHOTO_PERMISSION_REQUEST = `Alex Garcia / DealerSync — HiLineMotors only\n\nThe owner locally verified 233 matched vehicles and 12,556 HTTPS Photo Url List tokens at images.dealersync.com. Please confirm in writing that HiLine Motors and DealerIQ may retrieve, copy into private DealerIQ storage, and display these vehicle-specific photos to staff/customers. Confirm underlying photographer/site rights, retention/removal requirements, URL expiry, supported formats, primary-photo order, rate limits and permitted download/storage bandwidth. Owner attestation is not a substitute for this confirmation.\n\nPreferred lower-risk delivery: DealerSync supplies image bytes with exact HiLineMotors VIN/stock, photo order, source reference and SHA-256 manifest, using a separately authorized private byte-delivery pathway (not yet deployed). Alternatively approve an isolated IP-pinned retrieval helper for images.dealersync.com. No Cloudways/legacy jobs or other dealership feeds should change. Start with one photo each for three matched vehicles, then one cover per car (233), then the remainder only after capacity and final owner approval. No public bucket or arbitrary-URL proxy is requested.`;