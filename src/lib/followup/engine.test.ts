import { describe, it, expect } from "vitest";
import { decideTouch, isAllowedTime, nextAllowed, planSchedule, renderTemplate, validateTemplate, PRESET_STEPS, type TouchContext } from "./engine";

const H = { businessStart: "09:00", businessEnd: "19:00", quietStart: "20:00", quietEnd: "09:00" };
const base: TouchContext = { channel: "sms", consent: "granted", hasContact: true, templateApproved: true, enrollmentStatus: "active", dealerPaused: false, customerStatus: "new", takenOver: false, allowedNow: true, nextAllowedAt: new Date(), sentLast7d: 0, maxPerWeek: 3, providerConfigured: false, now: new Date() };

describe("timezone and quiet hours", () => {
  it("10pm Chicago is not allowed; 10am is", () => {
    expect(isAllowedTime(new Date("2026-11-10T04:00:00Z"), "America/Chicago", H)).toBe(false); // 22:00 CST
    expect(isAllowedTime(new Date("2026-11-10T16:00:00Z"), "America/Chicago", H)).toBe(true); // 10:00 CST
  });
  it("same instant differs by dealer timezone", () => {
    const t = new Date("2026-11-10T15:00:00Z"); // 10:00 New York, 07:00 Los Angeles
    expect(isAllowedTime(t, "America/New_York", H)).toBe(true);
    expect(isAllowedTime(t, "America/Los_Angeles", H)).toBe(false);
  });
  it("a 10pm immediate step moves to 9:00 next local morning", () => {
    expect(nextAllowed(new Date("2026-11-10T04:00:00Z"), "America/Chicago", H).toISOString()).toBe("2026-11-10T15:00:00.000Z");
  });
  it("plans the six default QR-lead steps at day 0,1,3,7,14,30", () => {
    const plan = planSchedule(new Date("2026-11-10T16:00:00Z"), PRESET_STEPS.new_qr_lead, "America/Chicago", H);
    expect(plan.map((p) => Math.round((p.scheduledFor.getTime() - Date.parse("2026-11-10T16:00:00Z")) / 864e5))).toEqual([0, 1, 3, 7, 14, 30]);
  });
});

describe("compliance gates", () => {
  it("no provider means held, never sent", () => expect(decideTouch(base)).toEqual({ action: "hold", reason: "provider_not_configured" }));
  it("sends only with provider + consent + approved template", () => expect(decideTouch({ ...base, providerConfigured: true }).action).toBe("send"));
  it("no text consent skips", () => expect(decideTouch({ ...base, consent: "none" })).toMatchObject({ reason: "no_sms_consent" }));
  it("opt-out skips even with provider", () => expect(decideTouch({ ...base, consent: "revoked", providerConfigured: true })).toMatchObject({ action: "skip", reason: "opted_out" }));
  it("sold lead and takeover skip", () => {
    expect(decideTouch({ ...base, customerStatus: "sold" })).toMatchObject({ reason: "lead_sold" });
    expect(decideTouch({ ...base, takenOver: true })).toMatchObject({ reason: "salesperson_takeover" });
  });
  it("phone steps never auto-dial", () => expect(decideTouch({ ...base, channel: "phone", consent: "none", providerConfigured: true })).toEqual({ action: "call_task" }));
  it("quiet hours defer", () => expect(decideTouch({ ...base, allowedNow: false })).toMatchObject({ action: "defer", reason: "quiet_or_closed_hours" }));
  it("weekly limit of 3 defers the 4th", () => expect(decideTouch({ ...base, sentLast7d: 3 })).toMatchObject({ action: "defer", reason: "weekly_limit" }));
  it("paused waits", () => expect(decideTouch({ ...base, dealerPaused: true })).toMatchObject({ action: "wait" }));
});

describe("templates", () => {
  it("blocks payment/financing promises and unknown fields", () => {
    expect(validateTemplate("You're pre-approved at 0% APR!").length).toBeGreaterThan(0);
    expect(validateTemplate("Hi {first_name}, {ssn}")).toContain("Unknown field {ssn}");
    expect(validateTemplate("Hi {first_name}, still interested in the {vehicle}?")).toEqual([]);
  });
  it("renders only given facts and adds STOP language", () => {
    expect(renderTemplate("Hi {first_name}, the {vehicle} is here.", "sms", { first_name: "Sam" })).toBe("Hi Sam, the the vehicle you asked about is here. Reply STOP to opt out.".replace("the the", "the"));
  });
});
