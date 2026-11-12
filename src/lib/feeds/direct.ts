import { z } from "zod";
import { snapshotSetupSchema, reviewInventorySnapshot } from "./snapshot";
import type { InventoryIdentity } from "@/lib/inventory/review";

/** Direct delivery has no Drive dependency or folder requirement. */
export const directSetupSchema = snapshotSetupSchema.extend({
  format: z.literal("csv").default("csv"),
});
export type DirectSetup = z.infer<typeof directSetupSchema>;

export function reviewDirectSnapshot(text: string, setup: DirectSetup, existing: InventoryIdentity[], generatedAt: string, now = Date.now()) {
  return reviewInventorySnapshot(text, setup, existing, generatedAt, now);
}

export function directDeliveryInstructions(providerDealerId: string, sourceId?: string): string {
  if (sourceId && !z.string().uuid().safeParse(sourceId).success) throw new Error("A provisioned source UUID is required");
  return `DealerIQ direct inventory delivery — PREPARATION ONLY; DO NOT START SENDING
DealerID: ${providerDealerId || "Confirm exact provider rooftop ID"}
POST https://newlook.dealeriq.co/api/public/feeds/${sourceId ?? "{provisioned-source-UUID}"}
${sourceId ? "Source address only; acceptance and activation remain unverified." : "No source has been provisioned for this request; this is an address pattern, not a usable endpoint."}
DealerIQ-controlled receiving storage only; personal Google Drive is not used. Please confirm DealerSync supports signed HTTPS POST.
Raw UTF-8 CSV; Content-Type: text/csv; charset=utf-8. No multipart, compression or JSON wrapper. Maximum 15 MiB; upload deadline 10 seconds.
X-DealerIQ-Timestamp: Unix seconds, within 300 seconds.
X-DealerIQ-Delivery: unique 8–128 character ID containing letters, digits, underscores or hyphens.
X-DealerIQ-Signature: hex HMAC-SHA256 of timestamp + "." + exact raw CSV bytes using a dedicated per-source secret.
X-DealerIQ-Source-Modified: source file Unix mtime; used for stale/future-file holds, not proof of completed transfer.
Preserve CSV bytes, BOM and line endings between signing and sending. On retry preserve delivery ID and CSV bytes; refresh timestamp and signature.
Filename: dealersync-dealeriq.csv. Exact DealerID required on every row; complete active inventory only. Confirm headers, row-count/completeness evidence, generation time, daily delivery timezone/window and photo rights using a current authorized sample.
Credentials will be provisioned and exchanged through an approved secure channel, not email/chat, URLs or database credentials. No credential is supplied here.
Keep legacy FTP delivery unchanged. Parallel test delivery only after the actual endpoint and credential are securely issued and owner-approved.
Current receiver is safety-locked (503). The staged receiver verifies private-byte hashes, deduplicates delivery/content IDs, leases processing and requires exact owner-approved headers before the existing atomic importer. Response statuses are imported, duplicate, held or processing; public responses never include vehicle rows. Isolated deployment and final owner activation are still required.`;
}