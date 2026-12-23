/** Hard staging locks: configuration cannot bypass unresolved release prerequisites. */
export const PUBLIC_STIP_PORTAL_ENABLED = false;
export const FOLLOWUP_DISPATCH_ENABLED = false;
/** Owner-approved Dec 17 2026 (Curtis Lacy): authorized SFTP/HTTPS inventory feeds may import. Public STIP portal and follow-up dispatch stay off. */
export const LIVE_FEED_INGESTION_ENABLED = true;
/** Owner-approved Nov 10 2026: public vehicle-QR Dave chat and consented lead capture. Follow-up dispatch stays off. */
export const CUSTOMER_QR_SUBMISSION_ENABLED = true;

export function requireReleaseGate(enabled: boolean, feature: string): void {
  if (!enabled) throw new Error(`${feature} is paused pending security and owner review.`);
}

/** Called before parsing, token reads, storage or customer data access. */
export function unavailableUploadResponse(): Response {
  return Response.json({ error: "Document uploads are unavailable. Contact your dealership directly." }, {
    status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "86400" },
  });
}/** Website chat opens metric: off until the additive storage in docs/remediation/09 is applied and the site row activated. */
export const WEBSITE_CHAT_OPENS_ENABLED = false;

/** Service Trade-Up offers: off until the additive columns in docs/remediation/13-service-offers.sql are owner-approved and applied. While off, no service offer is read, saved or applied. */
export const SERVICE_OFFERS_STORAGE_READY = false;

/** Service appraisal desk (claim, private photos, release, in-chat offer display): off until docs/remediation/14-service-appraisals.sql is owner-approved and applied. While off, a consented request still reaches the existing manager queue, and offers are given in person. */
export const SERVICE_APPRAISAL_STORAGE_READY = false;

/** Service QR as its own Digital Lot Traffic source: off until docs/remediation/15-service-qr-traffic.sql is owner-approved and applied. While off, service sign openings stay counted under Showroom QR and no Service QR numbers are shown. */
export const SERVICE_QR_TRAFFIC_READY = false;

/** DealerIQ Marketplace network (employer/lender links, dealer participation, My Garage requests and offers): off until docs/remediation/16-marketplace-network.sql is owner-approved and applied and the marketplace bridge is verified. While off, nothing is read or saved, the My Garage panel is hidden and enrollment is closed. */
export const MARKETPLACE_NETWORK_READY = false;

/** Employer enrollment only (owner-approved Dec 23 2026, drizzle/migrations/0159_network_employer_enrollment.sql applied): a verified contact asks to join with an exact headcount of 10 or more, a two-step administrator approves or revokes, an approved employer gets a share link and QR, and verified shoppers who choose to use it are counted. It opens nothing else: lenders, dealer participation, requests, offers, the marketplace bridge and email stay behind MARKETPLACE_NETWORK_READY, and their database functions do not exist. */
export const NETWORK_EMPLOYER_ENROLLMENT_READY = true;
