import { describe, it, expect } from "vitest";
import { calmPick } from "./calm-home";
const z = { overdueHandoffs: 0, waitingHandoffs: 0, toAcknowledge: 0, overdueTasks: 0, apptsNext2h: 0, unread: 0, dueTodayTasks: 0 };
describe("calm home", () => {
  it("overdue handoff is the one red item and opens handoffs", () => { const i = calmPick({ ...z, overdueHandoffs: 2, unread: 9 }); expect(i.tone).toBe("urgent"); expect(i.cta?.to).toBe("/c/$dealershipId/handoffs"); });
  it("waiting (not overdue) handoff is not red", () => expect(calmPick({ ...z, waitingHandoffs: 1 }).tone).toBe("normal"));
  it("unread messages open conversations", () => expect(calmPick({ ...z, unread: 3 }).cta?.to).toBe("/d/$dealershipId/conversations"));
  it("nothing due shows all clear", () => expect(calmPick(z).tone).toBe("done"));
});
