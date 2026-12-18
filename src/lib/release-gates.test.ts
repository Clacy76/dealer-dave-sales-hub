import { describe, expect, it } from "vitest";
import { PUBLIC_STIP_PORTAL_ENABLED, FOLLOWUP_DISPATCH_ENABLED, LIVE_FEED_INGESTION_ENABLED, CUSTOMER_QR_SUBMISSION_ENABLED, requireReleaseGate, unavailableUploadResponse } from "./release-gates";

describe("owner remediation release locks", () => {
  it("denies public document intake before reading any body", async () => {
    expect(PUBLIC_STIP_PORTAL_ENABLED).toBe(false);
    const response = unavailableUploadResponse();
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ error: "Document uploads are unavailable. Contact your dealership directly." });
  });
  it("keeps concurrent follow-up processing off", () => {
    expect(FOLLOWUP_DISPATCH_ENABLED).toBe(false);
    expect(() => requireReleaseGate(FOLLOWUP_DISPATCH_ENABLED, "Follow-up dispatch")).toThrow(/paused/);
  });
  it("allows owner-approved live feeds while other release locks stay closed", () => {
    expect(LIVE_FEED_INGESTION_ENABLED).toBe(true);
    expect(() => requireReleaseGate(LIVE_FEED_INGESTION_ENABLED, "Feed ingestion")).not.toThrow();
  });
  it("opens owner-approved vehicle-QR chat now that inquiries carry their own vehicle", () => {
    expect(CUSTOMER_QR_SUBMISSION_ENABLED).toBe(true);
    expect(() => requireReleaseGate(CUSTOMER_QR_SUBMISSION_ENABLED, "Customer submission")).not.toThrow();
  });
});