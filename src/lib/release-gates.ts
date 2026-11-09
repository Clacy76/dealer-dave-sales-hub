/** Hard staging locks: configuration cannot bypass unresolved release prerequisites. */
export const PUBLIC_STIP_PORTAL_ENABLED = false;
export const FOLLOWUP_DISPATCH_ENABLED = false;
export const LIVE_FEED_INGESTION_ENABLED = false;
export const CUSTOMER_QR_SUBMISSION_ENABLED = false;

export function requireReleaseGate(enabled: boolean, feature: string): void {
  if (!enabled) throw new Error(`${feature} is paused pending security and owner review.`);
}

/** Called before parsing, token reads, storage or customer data access. */
export function unavailableUploadResponse(): Response {
  return Response.json({ error: "Document uploads are unavailable. Contact your dealership directly." }, {
    status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "86400" },
  });
}