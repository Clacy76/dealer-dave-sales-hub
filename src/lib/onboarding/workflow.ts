import { z } from "zod";
import { safeFeedUrl } from "@/lib/feeds/security";
import { parseFeed, autoMapFeed } from "@/lib/feeds/parse";
import { validateRows } from "@/lib/inventory/csv";
import { directDeliveryInstructions } from "@/lib/feeds/direct";

export const ONBOARDING_VERSION = "2026-11-11.v2";
export const ONBOARDING_PROVIDERS = ["DealerSync", "vAuto", "CDK", "Reynolds", "Other"] as const;
export const setupSchema = z.object({
  dealershipId: z.string().uuid(), legalEntity: z.string().trim().min(2).max(160),
  signer: z.string().trim().min(2).max(120), title: z.string().trim().min(2).max(120),
  signerEmail: z.string().email().max(254), provider: z.enum(ONBOARDING_PROVIDERS),
  providerDealerId: z.string().trim().min(1).max(120),
  path: z.enum(["provider_request", "authorized_url", "manual_file"]),
  feedUrl: z.string().max(2000).default(""),
  format: z.enum(["auto", "csv", "xml", "json"]).default("auto"),
  transport: z.enum(["https_pull", "webhook_push", "manual_file", "sftp"]),
  scopeConfirmed: z.literal(true), photosAuthorized: z.boolean(), publishPrices: z.boolean(),
}).superRefine((d, ctx) => {
  if ((d.path === "authorized_url" || d.feedUrl !== "") && (!safeFeedUrl(d.feedUrl) || new URL(d.feedUrl).search || new URL(d.feedUrl).hash))
    ctx.addIssue({ code: "custom", path: ["feedUrl"], message: "Use a public HTTPS URL without logins, query secrets or fragments; credentials belong in the secure credential box." });
  if (d.path === "authorized_url" && d.transport !== "https_pull")
    ctx.addIssue({ code: "custom", path: ["transport"], message: "An authorized feed URL uses HTTPS pull." });
  if (d.path === "manual_file" && d.transport !== "manual_file")
    ctx.addIssue({ code: "custom", path: ["transport"], message: "File review uses manual upload." });
});
export type Setup = z.infer<typeof setupSchema>;

export function assertSetupSigner(isOwner: boolean, verifiedEmail: string, signerEmail: string) {
  if (!isOwner) throw new Error("Only this dealership's owner can prepare authorization");
  if (!verifiedEmail || verifiedEmail.toLowerCase() !== signerEmail.toLowerCase()) throw new Error("Use your verified account email for the setup acknowledgement");
}

// Provider labels map to existing storage values; no claimed direct API adapters.
export function storageProvider(provider: Setup["provider"]): "custom" | "vauto" | "cdk" {
  return provider === "vAuto" ? "vauto" : provider === "CDK" ? "cdk" : "custom";
}
export function providerRequest(dealer: string, d: Setup): string {
  return `Inventory release request — ${dealer}\nLegal entity: ${d.legalEntity}\nProvider: ${d.provider}\nProvider DealerID: ${d.providerDealerId}\nRequested delivery: ${d.transport}; ${d.format.toUpperCase()}\nRead-only inventory only: VIN, stock, year/make/model/trim, mileage, prices and explicit availability. Photos: ${d.photosAuthorized ? "dealer permission declared; provider rights still require verification" : "not authorized"}.\nExclude customer, credit, finance data and DMS write-back. Preserve the existing receiver; request parallel delivery only.\nAuthorized contact: ${d.signer}, ${d.title}, ${d.signerEmail}\nPlease supply your required release form, approval/reference and authorized delivery details. Do not send credentials by email.\nStatus: PREPARED ONLY — NOT SUBMITTED. Provider approval and legally reviewed signature evidence required.${d.provider === "vAuto" ? `\n\nvAuto partner request: confirm this rooftop's authorized third-party inventory export, whether CSV or XML is supported, the exact schema/header version, full-active semantics, DealerID field and value, photo URL field and redistribution rights, delivery mechanism and endpoint, secure credential exchange, refresh cadence, and provider approval/reference. No direct API permission, provider ID, feed format, filename, endpoint or column names are assumed. Each rooftop requires a separate release, source and delivery configuration.` : ""}${d.transport === "webhook_push" ? (d.provider === "DealerSync" ? `\n\n${directDeliveryInstructions(d.providerDealerId)}` : `\n\nSigned HTTPS staging supports owner-approved CSV or XML only. The exact rooftop source URL, content type, filename, signing credential and delivery schedule will be supplied separately after isolated provisioning; no endpoint or credential is active now.`) : ""}`;
}
export function authorizationText(dealer: string, d: Setup): string {
  return `DealerIQ Inventory Feed Authorization — DRAFT REQUIRES LEGAL REVIEW\nVersion: ${ONBOARDING_VERSION}\nDealer: ${dealer}\nLegal entity: ${d.legalEntity}\nSigner: ${d.signer}, ${d.title}\nEmail: ${d.signerEmail}\nProvider: ${d.provider} / DealerID: ${d.providerDealerId}\nDelivery: ${d.transport}; format: ${d.format}\nRead-only inventory for vehicle display, QR printing and D.A.I.V.E. No customer records, credit data or write-back.\nPhotos permission declared: ${d.photosAuthorized ? "Yes" : "No"}. Public price permission declared: ${d.publishPrices ? "Yes" : "No"}. Neither declaration changes live visibility.\nProvider-specific forms and written approval are required when applicable. Setup access window must be confirmed before access (Volkswagen of Richardson: approximately three hours). Credentials use secure intake only. Dealer may revoke authorization by written notice.\nNo commercial pricing is stated. The reviewed executed dealer agreement governs.\nSignature: ________________________ Date: ______________\nProvider approval/reference: ____________________________\nStatus: UNSIGNED DRAFT. A saved setup acknowledgement is not an executed agreement or a provider submission.`;
}
export function activationReadiness(d: { validImportedRows: number; signedAuthorization: boolean; providerApproved: boolean; egressVerified: boolean; ingestionEnabled: boolean }) {
  const blockers: string[] = [];
  if (!d.signedAuthorization) blockers.push("Reviewed signed authorization required");
  if (!d.providerApproved) blockers.push("Provider approval required");
  if (!d.egressVerified) blockers.push("Protected delivery and credential provisioning required");
  if (!d.ingestionEnabled) blockers.push("Automatic feeds are safety-locked");
  if (d.validImportedRows < 1) blockers.push("A valid committed import is required");
  return { ready: blockers.length === 0, blockers };
}
export function reviewAuthorizedFile(text: string, expectedDealerId?: string) {
  if (new TextEncoder().encode(text).byteLength > 2_000_000) throw new Error("Review files must be smaller than 2 MB");
  const parsed = parseFeed(text);
  if (expectedDealerId) {
    const index = parsed.headers.findIndex(h => /^dealer[\s_-]*id$/i.test(h));
    if (index < 0 || parsed.rows.some(row => row[index]?.trim() !== expectedDealerId)) throw new Error("The exact provider DealerID is missing or belongs to another rooftop");
  }
  const mapping = autoMapFeed(parsed.headers);
  if (mapping.vin === undefined && mapping.stock_number === undefined) throw new Error("VIN or stock mapping is required");
  const result = validateRows(parsed.rows, mapping);
  return { parsed, result };
}