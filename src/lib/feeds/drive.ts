import { z } from "zod";
import { parseFeed, mappingFromNames, autoMapFeed, mappingToNames } from "./parse";
import { validateRows } from "@/lib/inventory/csv";
import { dealerScopeErrors, inventoryDiff, type InventoryIdentity } from "@/lib/inventory/review";

export const DRIVE_VERSION = "2026-11-12.v1";
export const DRIVE_MAX_BYTES = 15 * 1024 * 1024;
export const driveSetupSchema = z.object({
  dealershipId: z.string().uuid(), provider: z.enum(["DealerSync", "vAuto", "CDK", "Reynolds", "Other"]),
  folderId: z.string().trim().regex(/^[A-Za-z0-9_-]{10,200}$/),
  fileName: z.string().trim().min(1).max(180).regex(/^[^/\\'\r\n]+\.csv$/i).default("dealersync-dealeriq.csv"),
  providerDealerId: z.string().trim().min(1).max(120),
  mapping: z.record(z.string().min(1).max(200)).refine(m => Object.keys(m).length <= 30).default({}),
  imageColumn: z.string().max(200).default(""),
  minRows: z.number().int().min(1).max(5000).default(1),
  maxMissingPercent: z.number().min(0).max(25).default(20),
  fullSnapshotConfirmed: z.literal(true), consent: z.literal(true), photosAuthorized: z.boolean().default(false),
});
export type DriveSetup = z.infer<typeof driveSetupSchema>;

export function selectDriveFile(files: { id: string; name: string; parents?: string[]; trashed?: boolean; mimeType?: string; modifiedTime?: string; size?: string }[], setup: Pick<DriveSetup, "folderId" | "fileName">) {
  const matches = files.filter(f => f.name === setup.fileName && !f.trashed && f.parents?.includes(setup.folderId));
  if (matches.length !== 1) throw new Error(matches.length ? "Multiple matching CSV files: confirm a single authoritative file in this folder." : "The exact CSV file was not found in the authorized folder.");
  const file = matches[0];
  if (!file || !/^[A-Za-z0-9_-]{10,200}$/.test(file.id) || file.mimeType?.startsWith("application/vnd.google-apps.")) throw new Error("A regular CSV file is required; shortcuts and Google documents are not accepted.");
  if (!file.modifiedTime || !Number.isFinite(Date.parse(file.modifiedTime))) throw new Error("Drive modification time is missing.");
  if (!file.size || !/^\d+$/.test(file.size) || Number(file.size) < 1 || Number(file.size) > DRIVE_MAX_BYTES) throw new Error("CSV must contain bytes and be no larger than 15 MB.");
  return file;
}

/** Provenance only: never fetched, rendered or promoted to approved vehicle photos. */
export function mapImageUrls(raw: string): { urls: string[]; rejected: number } {
  const tokens = raw.split(/[|;\n]/).map(s => s.trim()).filter(Boolean);
  const urls: string[] = []; let rejected = Math.max(0, tokens.length - 40);
  for (const token of tokens.slice(0, 40)) {
    try {
      const u = new URL(token);
      if (u.protocol !== "https:" || u.username || u.password || u.port || u.hash || u.search || token.length > 2000 || !u.hostname.includes(".") || /^\d/.test(u.hostname) || /(?:^|\.)(localhost|local|internal)$/.test(u.hostname)) throw new Error("Unsafe URL");
      if (!urls.includes(u.href)) urls.push(u.href);
    } catch { rejected++; }
  }
  return { urls, rejected };
}

/** Full snapshot must be clean before even proposing missing-vehicle review. No writes. */
export function reviewDriveSnapshot(text: string, setup: Omit<DriveSetup, "folderId">, existing: InventoryIdentity[], modifiedTime: string, now = Date.now()) {
  const blockers: string[] = [];
  if (new TextEncoder().encode(text).byteLength > DRIVE_MAX_BYTES) throw new Error("CSV exceeds 15 MB.");
  const parsed = parseFeed(text, "csv");
  if (parsed.headers.some(h => !h.trim()) || new Set(parsed.headers).size !== parsed.headers.length) throw new Error("Blank or duplicate headers require a fresh export.");
  if (parsed.rows.length > 5000) throw new Error("CSV exceeds 5000 vehicles.");
  const suggested = mappingToNames(autoMapFeed(parsed.headers), parsed.headers);
  const names: Record<string, string | undefined> = Object.keys(setup.mapping).length ? setup.mapping : suggested;
  if (!names["vin"] && !names["stock_number"]) throw new Error("Map VIN or stock before review.");
  for (const field of ["year", "make", "model"]) if (!names[field]) blockers.push(`Map ${field} before approval.`);
  const result = validateRows(parsed.rows, mappingFromNames(names as Record<string, string>, parsed.headers));
  const dealerColumn = parsed.headers.findIndex(h => /^(dealer[\s_-]*id|dealership[\s_-]*id)$/i.test(h.trim()));
  if (dealerColumn < 0) blockers.push("An exact DealerID column is required before automatic import.");
  const scopeErrors = dealerScopeErrors(parsed.headers, parsed.rows, setup.providerDealerId);
  if (scopeErrors.length) blockers.push("Another or missing DealerID was found: entire snapshot held.");
  if (parsed.rows.some(r => r.length !== parsed.headers.length)) blockers.push("Uneven CSV row widths: snapshot may be incomplete.");
  if (result.errors.length) blockers.push("Invalid rows: entire snapshot held.");
  if (result.duplicates.length) blockers.push("Duplicate VIN or stock: reconciliation required.");
  if (result.valid.some(r => !r.data.year || !r.data.make || !r.data.model)) blockers.push("Vehicle year/make/model is missing.");
  if (result.valid.some(r => r.data.status && r.data.status !== "available")) blockers.push("Feed contains non-active inventory; verify the full-active export contract.");
  if (result.valid.length < setup.minRows) blockers.push("Snapshot is below the dealer minimum row count.");
  const timestamp = Date.parse(modifiedTime);
  if (!Number.isFinite(timestamp) || now - timestamp > 36 * 3600_000 || timestamp > now + 300_000) blockers.push("Snapshot is stale or has an invalid future timestamp.");
  const diff = inventoryDiff(result.valid, existing);
  if (diff.conflicts) blockers.push("VIN/stock identity conflict with saved inventory.");
  const missingPercent = existing.length ? diff.notInFeed / existing.length * 100 : 0;
  if (missingPercent > setup.maxMissingPercent) blockers.push("Missing-vehicle percentage exceeds the dealer threshold.");
  const imageIndex = setup.imageColumn ? parsed.headers.indexOf(setup.imageColumn) : -1;
  if (setup.imageColumn && imageIndex < 0) blockers.push("The mapped photo column is missing.");
  const photos = parsed.rows.map((r, i) => ({ row: i + 2, ...mapImageUrls(imageIndex >= 0 ? r[imageIndex] ?? "" : "") }));
  return { headers: parsed.headers, mapping: names, totalRows: parsed.rows.length, validRows: result.valid.length, errors: [...scopeErrors, ...result.errors].slice(0, 50), duplicates: result.duplicates.length, diff, missingPercent, blockers, snapshotValidated: blockers.length === 0, photoUrls: photos.reduce((n, p) => n + p.urls.length, 0), rejectedPhotoUrls: photos.reduce((n, p) => n + p.rejected, 0), photoMappings: setup.photosAuthorized ? photos.filter(p => p.urls.length) : [], photosImported: false as const, inventoryWritten: false as const, missingAction: "review_only" as const };
}