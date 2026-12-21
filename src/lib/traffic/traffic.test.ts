import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { GATE_SOURCES, GUEST_SOURCES, PLACEMENT_LABEL, SERVICE_PLACEMENTS, SOURCE_LABEL, placementLabel, readServiceTraffic, servicePlacement, clampLimit, funnel, gateDecision, interestReasons, isLive, isPersonalizedAction, questionTopics, readPolicy, type GuestSession } from "./traffic";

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

describe("service QR source", () => {
  it("is a fourth source for counting, while browsers and guest limits keep the original three", () => {
    expect([...GUEST_SOURCES]).toEqual(["vehicle_qr", "showroom_qr", "lanyard_qr", "service_qr"]);
    expect([...GATE_SOURCES]).toEqual(["vehicle_qr", "showroom_qr", "lanyard_qr"]);
    expect(SOURCE_LABEL).toEqual({ vehicle_qr: "Vehicle QR", showroom_qr: "Showroom QR", lanyard_qr: "Lanyard QR", service_qr: "Service QR" });
  });
  it("labels the four trusted placements and treats anything else as not set", () => {
    expect([...SERVICE_PLACEMENTS].map((p) => PLACEMENT_LABEL[p])).toEqual(["Check-in", "Lounge", "Cashier / exit", "Pickup postcard"]);
    expect(servicePlacement("service-check-in")).toBe("check_in"); expect(servicePlacement("clay-cooley-service-check-in")).toBe("check_in");
    expect(servicePlacement("service-lounge")).toBe("lounge"); expect(servicePlacement("clay-cooley-service-lounge")).toBe("lounge");
    expect(servicePlacement("service-pickup")).toBe("cashier_exit"); expect(servicePlacement("service-pickup-postcard")).toBe("pickup_postcard");
    for (const x of ["service-certify", "clay-cooley-tabletop", "pickup_postcard", "toString", "__proto__", "", null, undefined, 7, { layout: "service-lounge" }]) expect(servicePlacement(x)).toBe("unknown");
    expect(placementLabel("pickup_postcard")).toBe("Pickup postcard");
    for (const x of ["unknown", "<b>lounge</b>", "constructor", null, undefined]) expect(placementLabel(x)).toBe("Placement not set");
  });
  it("matches the placement rule in the proposed database change", () => {
    const sql = readFileSync("docs/remediation/15-service-qr-traffic.sql", "utf8");
    for (const [layout, place] of [["service-check-in", "check_in"], ["clay-cooley-service-check-in", "check_in"], ["service-lounge", "lounge"], ["clay-cooley-service-lounge", "lounge"], ["service-pickup", "cashier_exit"], ["service-pickup-postcard", "pickup_postcard"]] as const) {
      expect(servicePlacement(layout)).toBe(place); expect(sql).toContain(`WHEN '${layout}' THEN '${place}'`);
    }
    expect(sql.match(/WHEN '[^']+' THEN '[^']+'/g)).toHaveLength(6);
    expect(sql).toContain("ELSE 'unknown' END");
  });
  it("reports nothing rather than zeros when the database does not send service numbers", () => {
    for (const raw of [undefined, null, 0, "", [], {}, { scans: 3 }, { by_placement: "x" }]) expect(readServiceTraffic(raw)).toBeNull();
  });
  it("lists the four placements, keeps scans and visits apart and files unexpected placements under not set", () => {
    const t = readServiceTraffic({ scans: 999, visits: 999, by_placement: [
      { placement: "pickup_postcard", scans: 2, visits: 1, chats: 2, requests: 1 }, { placement: "check_in", scans: 1, visits: 1, chats: 0, requests: 0 },
      { placement: "showroom", scans: 4, visits: -3, chats: "x", requests: null }, { placement: "<script>", scans: 1.9 }, null,
    ] })!;
    expect(t.rows.map((r) => r.label)).toEqual(["Check-in", "Lounge", "Cashier / exit", "Pickup postcard", "Placement not set"]);
    expect(t.rows.find((r) => r.placement === "pickup_postcard")).toMatchObject({ scans: 2, visits: 1, chats: 2, requests: 1 });
    expect(t.rows.find((r) => r.placement === "lounge")).toMatchObject({ scans: 0, visits: 0, chats: 0, requests: 0 });
    expect(t.rows.find((r) => r.placement === "unknown")).toMatchObject({ scans: 5, visits: 0, chats: 0, requests: 0 });
    expect([t.scans, t.visits]).toEqual([8, 2]);
    expect(readServiceTraffic({ by_placement: [] })!.rows.map((r) => r.placement)).toEqual(["check_in", "lounge", "cashier_exit", "pickup_postcard"]);
  });
});
