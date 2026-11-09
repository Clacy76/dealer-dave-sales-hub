import { describe, it, expect } from "vitest";
import { focusQueue, applyOrder, move, readLayout } from "./focus";
const z = { overdueHandoffs: 0, waitingHandoffs: 0, toAcknowledge: 0, overdueTasks: 0, apptsNext2h: 0, unread: 0, dueTodayTasks: 0 };
describe("focus queue", () => {
  it("overdue handoff is always first and red", () => { const q = focusQueue({ ...z, overdueHandoffs: 1, waitingHandoffs: 2, overdueTasks: 3, unread: 4 }); expect(q[0]!.key).toBe("handoff_overdue"); expect(q[0]!.urgency).toBe("overdue"); });
  it("waiting handoff beats overdue task", () => expect(focusQueue({ ...z, waitingHandoffs: 1, overdueTasks: 5 })[0]!.key).toBe("handoff_waiting"));
  it("unread is informational blue", () => expect(focusQueue({ ...z, unread: 2 })[0]!.urgency).toBe("info"));
  it("nothing to do is green done", () => { const q = focusQueue(z); expect(q).toHaveLength(1); expect(q[0]!.urgency).toBe("done"); });
});
describe("layout", () => {
  it("drops unknown ids and appends new cards", () => expect(applyOrder(["a", "b", "c"], ["c", "x", "a"])).toEqual(["c", "a", "b"]));
  it("move stays in bounds", () => { expect(move(["a", "b"], "a", -1)).toEqual(["a", "b"]); expect(move(["a", "b"], "a", 1)).toEqual(["b", "a"]); });
  it("defaults to focus landing on bad data", () => expect(readLayout("nope", ["a"], ["b"]).landing).toBe("focus"));
});
