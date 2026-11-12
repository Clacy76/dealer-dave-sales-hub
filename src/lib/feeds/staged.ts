import { z } from "zod";
import { mappingFromNames } from "./parse";

export const STAGED_FEED_BUCKET = "feed-quarantine";
export const STAGED_FEED_MAX_ATTEMPTS = 5;

export const stagedReviewSchema = z.object({
  sourceId: z.string().uuid(),
  dealershipId: z.string().uuid(),
  provider: z.enum(["DealerSync", "vAuto", "CDK", "Reynolds", "Other"]),
  providerDealerId: z.string().trim().min(1).max(120),
  fileName: z.string().trim().min(1).max(180).regex(/^[^/\\'\r\n]+\.(?:csv|xml)$/i),
  format: z.enum(["csv", "xml"]).default("csv"),
  headers: z.array(z.string().trim().min(1).max(200)).min(4).max(200),
  mapping: z.record(z.string().min(1).max(200)).refine(m => Object.keys(m).length <= 30),
  imageColumn: z.string().max(200).default(""),
  minRows: z.number().int().min(1).max(5000),
  maxMissingPercent: z.number().min(0).max(25),
  fullSnapshotConfirmed: z.literal(true),
  consent: z.literal(true),
  photosAuthorized: z.boolean().default(false),
});
export type StagedReviewInput = z.infer<typeof stagedReviewSchema>;

export const stagedActivationSchema = stagedReviewSchema.extend({
  headerSha256: z.string().regex(/^[a-f0-9]{64}$/),
  active: z.boolean(),
  reviewedBy: z.string().uuid(),
  reviewedAt: z.string().datetime({ offset: true }),
});
export type StagedActivation = z.infer<typeof stagedActivationSchema>;

export async function headerFingerprint(headers: string[]): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(headers));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
}

export function checkedHeaderMapping(headers: string[], mapping: Record<string, string>) {
  if (new Set(headers).size !== headers.length) throw new Error("Duplicate headers require a fresh export");
  mappingFromNames(mapping, headers);
  for (const field of ["year", "make", "model"]) if (!mapping[field]) throw new Error(`Map ${field} before saving`);
  if (!mapping["vin"] && !mapping["stock_number"]) throw new Error("Map VIN or stock before saving");
  if (mapping["imageColumn"]) throw new Error("Photo columns are provenance only, not inventory targets");
}

/** Source mtime is evidence for staleness checks, not proof that a transfer completed. */
export function sourceModifiedProblem(headers: Headers, nowSeconds = Math.floor(Date.now() / 1000)): string | null {
  const value = headers.get("x-dealeriq-source-modified") ?? "";
  if (!/^\d{9,11}$/.test(value)) return "Invalid source modification time";
  const modified = Number(value);
  if (modified > nowSeconds + 300) return "Source modification time is in the future";
  return null;
}

export function sourceModifiedIso(headers: Headers): string {
  return new Date(Number(headers.get("x-dealeriq-source-modified")) * 1000).toISOString();
}

export function activationRecord(raw: unknown): StagedActivation {
  const row = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  return stagedActivationSchema.parse({
    sourceId: row["source_id"] ?? row["sourceId"],
    dealershipId: row["dealership_id"] ?? row["dealershipId"],
    provider: row["provider"],
    providerDealerId: row["provider_dealer_id"] ?? row["providerDealerId"],
    fileName: row["file_name"] ?? row["fileName"],
    format: row["format"] ?? "csv",
    headers: row["headers"],
    headerSha256: row["header_sha256"] ?? row["headerSha256"],
    mapping: row["mapping"],
    imageColumn: row["image_column"] ?? row["imageColumn"] ?? "",
    minRows: row["min_rows"] ?? row["minRows"],
    maxMissingPercent: Number(row["max_missing_percent"] ?? row["maxMissingPercent"]),
    fullSnapshotConfirmed: row["full_snapshot_confirmed"] ?? row["fullSnapshotConfirmed"],
    consent: row["consent_confirmed"] ?? row["consent"],
    photosAuthorized: row["photos_authorized"] ?? row["photosAuthorized"] ?? false,
    active: row["active"],
    reviewedBy: row["reviewed_by"] ?? row["reviewedBy"],
    reviewedAt: row["reviewed_at"] ?? row["reviewedAt"],
  });
}
