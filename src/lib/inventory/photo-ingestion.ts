import { z } from "zod";
import { HILINE_PHOTO_DEALERSHIP } from "./photo-csv";

// Deliberate code gate: secrets, browser controls and owner attestation cannot unlock it.
export const PHOTO_BYTE_INGESTION_ENABLED = false;
// Capacity limits, not expected inventory totals; actual phases derive from their manifest.
export const PHOTO_PHASE_LIMITS = { canary: 3, covers: 5000, galleries: 500000 } as const;
export const PHOTO_UPLOAD_BYTES = 10 * 1024 * 1024;
export const PHOTO_MAX_ATTEMPTS = 3;
export const PHOTO_CONCURRENCY = 1;
const digest = z.string().regex(/^[a-f0-9]{64}$/);
export const photoItemSchema = z.object({ vehicleId: z.string().uuid(), sourceHash: digest, ordinal: z.number().int().min(0).max(99) }).strict();
export const photoJobSchema = z.object({
  dealershipId: z.literal(HILINE_PHOTO_DEALERSHIP), providerDealerId: z.literal("HiLineMotors"),
  host: z.literal("images.dealersync.com"), phase: z.enum(["canary", "covers", "galleries"]),
  csvHash: digest, authorizationId: z.string().uuid(),
  confirmation: z.enum(["APPROVE 3 COVER TEST", "APPROVE CURRENT FEED COVERS", "APPROVE FULL GALLERIES"]),
  items: z.array(photoItemSchema).min(1).max(PHOTO_PHASE_LIMITS.galleries),
}).strict().superRefine((job, ctx) => {
  const expected = { canary: "APPROVE 3 COVER TEST", covers: "APPROVE CURRENT FEED COVERS", galleries: "APPROVE FULL GALLERIES" };
  if (job.confirmation !== expected[job.phase]) ctx.addIssue({ code: "custom", message: "Phase confirmation mismatch" });
  if (job.phase === "canary" && job.items.length !== 3) ctx.addIssue({ code: "custom", message: "Three reviewed covers required" });
  if (new Set(job.items.map(i => i.vehicleId)).size > PHOTO_PHASE_LIMITS.covers) ctx.addIssue({ code: "custom", message: "Vehicle capacity exceeded" });
  const keys = job.items.map(i => `${i.vehicleId}/${i.sourceHash}`);
  if (new Set(keys).size !== keys.length) ctx.addIssue({ code: "custom", message: "Duplicate source identity" });
  const positions = job.items.map(i => `${i.vehicleId}/${i.ordinal}`);
  if (new Set(positions).size !== positions.length) ctx.addIssue({ code: "custom", message: "Duplicate gallery position" });
  if (job.phase !== "galleries" && (job.items.some(i => i.ordinal !== 0) || new Set(job.items.map(i => i.vehicleId)).size !== job.items.length)) ctx.addIssue({ code: "custom", message: "One first cover per vehicle required" });
});
export type PhotoJobInput = z.infer<typeof photoJobSchema>;
export const photoReceiptSchema = z.object({
  jobId: z.string().uuid(), itemId: z.string().uuid(), leaseToken: z.string().uuid(),
  contentHash: digest, width: z.number().int().min(16).max(12000), height: z.number().int().min(16).max(12000),
  bytes: z.number().int().min(1).max(PHOTO_UPLOAD_BYTES),
  sanitizer: z.enum(["pillow-rgb-jpeg-v1", "php-gd-rgb-jpeg-v1"]),
}).strict().refine(r => r.width * r.height <= 24_000_000, "Pixel limit");
export type PhotoReceipt = z.infer<typeof photoReceiptSchema>;

/** Local dry-run only; never sends source URLs to the app. */
export function selectPhotoPhase(items: z.infer<typeof photoItemSchema>[], phase: keyof typeof PHOTO_PHASE_LIMITS) {
  const parsed = items.map(i => photoItemSchema.parse({ vehicleId: i.vehicleId, sourceHash: i.sourceHash, ordinal: i.ordinal }));
  const selected = phase === "galleries" ? parsed : parsed.filter(i => i.ordinal === 0);
  const result = phase === "canary" ? selected.slice(0, 3) : selected;
  if (result.length > PHOTO_PHASE_LIMITS[phase]) throw new Error("Photo phase capacity exceeded");
  const keys = result.map(i => `${i.vehicleId}/${i.sourceHash}`);
  if (new Set(keys).size !== result.length || (phase !== "galleries" && new Set(result.map(i => i.vehicleId)).size !== result.length)) throw new Error("Duplicate source/cover identity");
  const expected = phase === "canary" ? 3 : selected.length;
  return { phase, items: result, selected: result.length, expected, ready: expected > 0 && result.length === expected, concurrency: PHOTO_CONCURRENCY, maxAttempts: PHOTO_MAX_ATTEMPTS };
}

/** Only the metadata-free baseline JPEG emitted by the trusted helper is accepted. */
export function jpegDimensions(bytes: Uint8Array) {
  if (bytes.length < 4 || bytes[0] !== 255 || bytes[1] !== 216 || bytes.at(-2) !== 255 || bytes.at(-1) !== 217) throw new Error("Invalid JPEG");
  let offset = 2;
  let dimensions: { width: number; height: number } | undefined;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 255) throw new Error("Invalid JPEG segment");
    const marker = bytes[offset + 1];
    const size = (bytes[offset + 2] ?? 0) * 256 + (bytes[offset + 3] ?? 0);
    if (size < 2 || offset + size + 2 > bytes.length) throw new Error("Invalid JPEG length");
    if (marker === 225 || marker === 226 || marker === 254) throw new Error("JPEG metadata rejected");
    if (marker === 192) {
      if (size < 8 || bytes[offset + 4] !== 8) throw new Error("Invalid JPEG frame");
      dimensions = { height: (bytes[offset + 5] ?? 0) * 256 + (bytes[offset + 6] ?? 0), width: (bytes[offset + 7] ?? 0) * 256 + (bytes[offset + 8] ?? 0) };
    }
    if (marker === 218) break;
    offset += size + 2;
  }
  if (!dimensions || Math.min(dimensions.width, dimensions.height) < 16 || Math.max(dimensions.width, dimensions.height) > 12000 || dimensions.width * dimensions.height > 24_000_000) throw new Error("JPEG dimensions rejected");
  return dimensions;
}

export function receiptSigningText(receipt: PhotoReceipt) {
  return [receipt.jobId, receipt.itemId, receipt.leaseToken, receipt.contentHash, receipt.width, receipt.height, receipt.bytes, receipt.sanitizer].join("\n");
}