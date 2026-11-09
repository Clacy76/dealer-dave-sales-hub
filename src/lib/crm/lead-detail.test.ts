import { describe, it, expect } from "vitest";
import { milestones, progress, nextStep, type LeadFacts } from "./lead-detail";
const base: LeadFacts = { status: "new", hasContact: true, hasVehicle: true, hasConversation: true, handoff: null, nextAppointmentAt: null, hadAppointment: false, dealStatus: null, paperworkSigned: false };
const now = Date.parse("2026-11-09T12:00:00Z");
describe("lead detail", () => {
  it("handoff request wins and is urgent", () => expect(nextStep({ ...base, handoff: "requested", hasContact: false }, now)).toMatchObject({ id: "claim", urgent: true }));
  it("missing contact asks for contact", () => expect(nextStep({ ...base, hasContact: false }, now)?.id).toBe("contact"));
  it("no appointment invites a test drive", () => expect(nextStep(base, now)?.id).toBe("book"));
  it("appointment within a day comes first", () => expect(nextStep({ ...base, hasContact: false, nextAppointmentAt: "2026-11-09T15:00:00Z" }, now)?.id).toBe("appt"));
  it("sold or lost has no next step", () => { expect(nextStep({ ...base, status: "sold" }, now)).toBeNull(); expect(nextStep({ ...base, status: "lost" }, now)).toBeNull(); });
  it("sold completes the road map", () => expect(progress(milestones({ ...base, status: "sold" }))).toBe(100));
  it("fresh lead with nothing is not complete", () => expect(progress(milestones({ ...base, hasContact: false, hasVehicle: false, hasConversation: false }))).toBe(13));
});
