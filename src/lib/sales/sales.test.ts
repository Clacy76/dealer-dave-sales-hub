import { describe, it, expect } from "vitest";
import { followUpBucket, zonedInputToIso, isoToZonedInput, templateDraft, STAGES, CALL_RESULTS, telHref } from "./sales";

describe("DealerIQ Sales rules", () => {
  it("has exactly the six requested stages", () => {
    expect(STAGES.map((s) => s.label)).toEqual(["New", "Contacted", "Follow-up", "Demo Scheduled", "Won", "Lost"]);
  });
  it("has exactly the seven requested call results", () => {
    expect(CALL_RESULTS.map((s) => s.id)).toEqual(["no_answer", "voicemail", "gatekeeper", "reached_decision_maker", "callback", "demo_booked", "not_interested"]);
  });
  it("buckets follow-ups into overdue / today / upcoming", () => {
    const now = new Date(2026, 10, 24, 12, 0);
    expect(followUpBucket(new Date(2026, 10, 23, 9).toISOString(), now)).toBe("overdue");
    expect(followUpBucket(new Date(2026, 10, 24, 9).toISOString(), now)).toBe("overdue");
    expect(followUpBucket(new Date(2026, 10, 24, 16).toISOString(), now)).toBe("today");
    expect(followUpBucket(new Date(2026, 10, 25, 9).toISOString(), now)).toBe("upcoming");
    expect(followUpBucket(null, now)).toBe("none");
  });
  it("converts appointment wall time in the chosen timezone", () => {
    expect(zonedInputToIso("2026-11-24T14:30", "America/Chicago")).toBe("2026-11-24T20:30:00.000Z");
    expect(zonedInputToIso("2026-07-01T09:00", "America/New_York")).toBe("2026-07-01T13:00:00.000Z");
    expect(isoToZonedInput("2026-11-24T20:30:00.000Z", "America/Chicago")).toBe("2026-11-24T14:30");
  });
  it("templates never quote pricing", () => {
    for (const p of ["first_outreach", "post_call", "demo_confirmation"] as const) {
      const d = templateDraft(p, { store_name: "Test Motors", contact_name: "Pat Lee" });
      expect(d.body).not.toMatch(/\$\d/);
      expect(d.body).toContain("Hi Pat,");
    }
  });
  it("builds dialable phone links", () => { expect(telHref("(214) 555-0100")).toBe("tel:2145550100"); });
});
import { CALL_PLAYBOOK, SAMPLE_SHOWROOM_URL } from "./sales";
describe("Calling Bible guidance", () => {
  const drafts = (["first_outreach", "post_call", "demo_confirmation"] as const).map((p) => templateDraft(p, { store_name: "Test Motors", contact_name: "Pat Lee" }));
  it("defaults to a 15-minute visit with Curtis", () => { for (const d of drafts) expect(d.body).toMatch(/15-minute visit with Curtis/); });
  it("labels the sample showroom link as demo", () => { expect(drafts[0]!.body).toContain(`${SAMPLE_SHOWROOM_URL}`); expect(drafts[0]!.body).toMatch(/sample showroom \(demo data/); });
  it("never claims an attachment, promotion or guaranteed results", () => { for (const d of drafts) expect(d.body).not.toMatch(/attached|attachment|% off|guarantee/i); });
  it("keeps the internal playbook out of customer drafts", () => { for (const d of drafts) for (const rule of CALL_PLAYBOOK) expect(d.body).not.toContain(rule); });
  it("routes franchise/group pricing to Curtis", () => { expect(CALL_PLAYBOOK.some((r) => /group pricing.*Curtis/.test(r))).toBe(true); });
});
