import { describe, it, expect } from "vitest";
import { alternativeCandidates, alternativesScope, roomierAlternatives } from "./vehicle-specs";
import { daveSalesPrompt } from "./sales-brain";

const rows = (n: number, body: string) => Array.from({ length: n }, (_, i) => ({ id: `${body}${i}`, body_style: body }));

describe("roomier alternatives candidate scope", () => {
  it("keeps sedans for a 4-seat car like a BMW M2 (old filter wrongly dropped them)", () => {
    const c = alternativeCandidates([...rows(3, "Sedan"), ...rows(2, "SUV")], 4);
    expect(c.filter(r => r.body_style === "Sedan")).toHaveLength(3);
  });
  it("skips small bodies only when the current car seats 5+", () => {
    expect(alternativeCandidates([...rows(3, "Sedan"), ...rows(2, "SUV")], 5)).toHaveLength(2);
  });
  it("keeps cars with no listed body type", () => {
    expect(alternativeCandidates([{ body_style: null }], 5)).toHaveLength(1);
  });
  it("a car past the old 60th position can still be the roomier pick", () => {
    const opts = Array.from({ length: 124 }, (_, i) => ({ title: `c${i}`, body: "SUV", seats: i === 120 ? 8 : 5, rows: i === 120 ? 3 : 2, link: "" }));
    expect(roomierAlternatives(5, opts)[0]?.title).toBe("c120");
  });
  it("reports bounded scope truthfully and never implies none", () => {
    expect(alternativesScope(450, 300, 400).complete).toBe(false);
    expect(alternativesScope(120, 90, 400).complete).toBe(true);
    expect(alternativesScope(0, 0, 400).note).toMatch(/never means the dealership has none/);
  });
  it("prompt forbids concluding none from INTEL.alternatives", () => {
    expect(daveSalesPrompt("Hiline Motors", "en")).toContain("never means the dealership has none");
  });
});
