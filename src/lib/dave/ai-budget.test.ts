import { describe, expect, it } from "vitest";
import { budgetVerdict, DAVE_COST_ESTIMATE, hourlyKind } from "./ai-budget";
describe("per-dealer Dave budget", () => {
  it("no cap never blocks", () => expect(budgetVerdict(9999, 1, null, 80)).toBe("ok"));
  it("cap reached blocks the call", () => expect(budgetVerdict(49.95, DAVE_COST_ESTIMATE.text, 50, 80)).toBe("capped"));
  it("warning level warns but allows", () => expect(budgetVerdict(39.95, 0.1, 50, 80)).toBe("warn"));
  it("below warning is ok", () => expect(budgetVerdict(10, 0.1, 50, 80)).toBe("ok"));
  it("live voice reserves a full session", () => expect(budgetVerdict(49.5, DAVE_COST_ESTIMATE.live, 50, 80)).toBe("capped"));
  it("tts and live share the hourly voice limiter", () => { expect(hourlyKind("tts")).toBe("voice"); expect(hourlyKind("live")).toBe("voice"); expect(hourlyKind("text")).toBe("text"); });
});
