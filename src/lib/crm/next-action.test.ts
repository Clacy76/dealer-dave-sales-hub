import { describe, it, expect } from "vitest";
import { nextAction, type SpotlightFacts } from "./next-action";
const base: SpotlightFacts = { handoffStatus: "none", handoffClaimedByMe: false, hasUpcomingAppointment: false, overdueTask: null, openTask: null, dealStatus: null, hasVehicle: true, hasContact: true };
describe("spotlight next action", () => {
  it("a waiting Dave handoff comes first", () => expect(nextAction({ ...base, handoffStatus: "requested", overdueTask: "Call" }).key).toBe("accept_handoff"));
  it("overdue follow-up beats scheduling", () => expect(nextAction({ ...base, overdueTask: "Call back" }).key).toBe("overdue_task"));
  it("no vehicle linked asks to pick one", () => expect(nextAction({ ...base, hasVehicle: false }).key).toBe("pick_vehicle"));
  it("vehicle and contact but no appointment suggests a test drive", () => expect(nextAction(base).key).toBe("schedule"));
});
