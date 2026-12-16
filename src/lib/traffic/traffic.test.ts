import { describe, expect, it } from "vitest";
import { clampLimit, funnel, gateDecision, interestReasons, isLive, isPersonalizedAction, questionTopics, readPolicy, type GuestSession } from "./traffic";

const base: GuestSession = { id: "s", source: "vehicle_qr", visit_number: 1, started_at: "2026-12-16T10:00:00Z", last_seen_at: "2026-12-16T10:00:00Z", engaged_ms: 0, questions: 0, vehicles_viewed: 1, gate_shown_at: null, salesperson_requested_at: null, customer_id: null };

describe("guest gate", () => {
  it("defaults QR to progressive with 5 completed replies", () => {
    expect(readPolicy(null)).toEqual({ mode: "progressive", limit: 5 });
    expect(readPolicy({ mode: "nonsense", limit: 99 })).toEqual({ mode: "progressive", limit: 30 });
  });
  it("lets a guest chat for five replies and offers save before the sixth question", () => {
    const p = { mode: "progressive" as const, limit: 5 };
    for (let replies = 0; replies < 5; replies++) expect(gateDecision(p, replies, false, "Does it have CarPlay?")).toBe("chat");
    expect(gateDecision(p, 5, false, "Does it have CarPlay?")).toBe("save_prompt");
  });
  it("offers save before a personalized action even under the limit, in English and Spanish", () => {
    const p = { mode: "progressive" as const, limit: 5 };
    expect(gateDecision(p, 1, false, "Can I schedule a test drive tomorrow?")).toBe("save_prompt");
    expect(gateDecision(p, 1, false, "Quiero una prueba de manejo")).toBe("save_prompt");
    expect(isPersonalizedAction("What colors does it come in?")).toBe(false);
  });
  it("strict verifies first, open never prompts, and verified shoppers are never gated", () => {
    expect(gateDecision({ mode: "strict", limit: 5 }, 0, false)).toBe("verify_first");
    expect(gateDecision({ mode: "open", limit: 5 }, 25, false, "book a test drive")).toBe("chat");
    expect(gateDecision({ mode: "strict", limit: 5 }, 12, true)).toBe("chat");
  });
  it("keeps limits between 1 and 30", () => {
    expect(clampLimit(0)).toBe(1); expect(clampLimit(31)).toBe(30); expect(clampLimit("7")).toBe(7); expect(clampLimit("x")).toBe(5);
  });
});

describe("lot traffic signals", () => {
  it("tags topics without keeping the question", () => {
    expect(questionTopics("How much is the monthly payment with my trade?")).toEqual(["price", "payment", "trade"]);
    expect(questionTopics("hello")).toEqual([]);
  });
  it("is live only within five minutes of the last activity", () => {
    const now = new Date("2026-12-16T10:04:00Z").getTime();
    expect(isLive(base, now)).toBe(true);
    expect(isLive(base, now + 2 * 60 * 1000)).toBe(false);
  });
  it("needs two recorded reasons for high interest, and gives them", () => {
    expect(interestReasons(base)).toEqual({ high: false, reasons: [] });
    expect(interestReasons({ ...base, questions: 3 }).high).toBe(false);
    const r = interestReasons({ ...base, questions: 4, visit_number: 2 }, ["price"]);
    expect(r.high).toBe(true);
    expect(r.reasons).toEqual(["Came back (visit 2)", "Asked 4 questions", "Asked about price"]);
  });
  it("treats a salesperson request as high interest on its own", () => {
    expect(interestReasons({ ...base, salesperson_requested_at: "2026-12-16T10:01:00Z" })).toEqual({ high: true, reasons: ["Asked for a salesperson"] });
  });
  it("builds the funnel as shares of QR openings and survives zero traffic", () => {
    expect(funnel({ sessions: 10, viewed_vehicle: 8, asked: 4, gate: 2, save_started: 1, identified: 1 }).map((s) => s.pct)).toEqual([100, 80, 40, 20, 10, 10]);
    expect(funnel({ sessions: 0, viewed_vehicle: 0, asked: 0, gate: 0, save_started: 0, identified: 0 }).every((s) => s.pct === 0)).toBe(true);
  });
});
