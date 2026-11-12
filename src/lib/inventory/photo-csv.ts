import { autoMap, parseCSV, validateRows } from "./csv";
import { approvedFeedUrl, safeFeedUrl } from "../feeds/security";

export const HILINE_PHOTO_DEALERSHIP = "18e41ad9-fe06-407b-9533-d02c7c1830b9";
// No host or redistribution permission has been verified. Never populated from user input.
export const PHOTO_SOURCE_APPROVALS: Readonly<Record<string, { hosts: readonly string[]; rightsReference: string }>> = {};
type Identity = { id: string; dealership_id: string; vin: string | null; stock_number: string | null };

export function photoCsvHeaders(text: string) {
  if (new TextEncoder().encode(text).byteLength > 10 * 1024 * 1024) throw new Error("CSV exceeds 10 MB.");
  return parseCSV(text)[0] ?? [];
}

/** Metadata-only review. Never fetch URLs, display remote images, or authorize writes. */
export function reviewPhotoCsv(text: string, selected: string[], separator: string, existing: Identity[], dealershipId: string, rightsConfirmed: boolean) {
  if (dealershipId !== HILINE_PHOTO_DEALERSHIP) throw new Error("This DealerSync photo review is HiLine-only.");
  const headers = photoCsvHeaders(text);
  if (new Set(headers).size !== headers.length) throw new Error("Duplicate CSV headers must be resolved.");
  const body = parseCSV(text).slice(1);
  if (!body.length || body.length > 5000) throw new Error("Choose a complete CSV with 1–5,000 rows.");
  const dealer = headers.findIndex(h => /^dealer[\s_-]*id$/i.test(h.trim()));
  if (dealer < 0 || body.some(row => row[dealer]?.trim() !== "HiLineMotors")) throw new Error("Every row must have exact DealerID HiLineMotors.");
  if (!selected.length || selected.some(h => !headers.includes(h))) throw new Error("Select the actual photo URL column(s).");
  if (!["single", "|", ";", ","].includes(separator)) throw new Error("Select the provider-confirmed photo separator.");
  const mapped = autoMap(headers);
  const validated = validateRows(body, { ...(mapped.vin !== undefined ? { vin: mapped.vin } : {}), ...(mapped.stock_number !== undefined ? { stock_number: mapped.stock_number } : {}) });
  if (validated.errors.length || validated.duplicates.length) throw new Error("VIN/stock rows must be valid and unique.");
  let matched = 0, unmatched = 0, conflicts = 0, rowsWithUrls = 0, urls = 0, rejected = 0, approved = 0;
  const hosts = new Set<string>();
  const normalize = (v: string | null | undefined) => (v ?? "").trim().toUpperCase();
  const scoped = existing.filter(v => v.dealership_id === dealershipId);
  const approval = PHOTO_SOURCE_APPROVALS[dealershipId];
  for (const row of validated.valid) {
    const vin = normalize(String(row.data.vin ?? "")), stock = normalize(String(row.data.stock_number ?? ""));
    const a = vin ? scoped.filter(v => normalize(v.vin) === vin) : [];
    const b = stock ? scoped.filter(v => normalize(v.stock_number) === stock) : [];
    if (a.length > 1 || b.length > 1 || (a[0] && b[0] && a[0].id !== b[0].id) || (!a[0] && b[0]?.vin && vin && normalize(b[0].vin) !== vin)) { conflicts++; continue; }
    if (!(a[0] ?? b[0])) { unmatched++; continue; }
    matched++;
    const cells = body[row.row_number - 2] ?? [];
    const entries = [...new Set(selected.flatMap(h => {
      const value = (cells[headers.indexOf(h)] ?? "").trim();
      return separator === "single" ? [value] : value.split(separator).map(s => s.trim());
    }).filter(Boolean))];
    if (entries.length) rowsWithUrls++;
    for (const value of entries) {
      const url = value.length <= 2048 ? safeFeedUrl(value) : null;
      if (!url || url.hash) { rejected++; continue; }
      urls++; hosts.add(url.hostname);
      if (rightsConfirmed && approval?.rightsReference && approvedFeedUrl(value, approval.hosts)) approved++;
    }
  }
  return { totalRows: body.length, matched, unmatched, conflicts, rowsWithUrls, urls, rejected, approved, hosts: [...hosts].sort(), columns: selected, imported: 0, downloadEnabled: false as const };
}