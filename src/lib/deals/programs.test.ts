import { describe, it, expect } from "vitest";
import { isProgramLive, rateProgramFor, type Program } from "./programs";

const base: Program = { id: "r1", kind: "special_rate", title: "1.9% promo", details: null, amount: null, apr_pct: 1.9, term_min: 36, term_max: 60,
  vehicle_condition: "new", applies_to: null, starts_on: "2026-11-01", ends_on: "2026-11-30", fine_print: null, active: true };
const today = new Date("2026-11-09T12:00:00Z");

describe("dealer programs", () => {
  it("expired or future programs are not live", () => {
    expect(isProgramLive({ ...base, ends_on: "2026-11-08" }, today)).toBe(false);
    expect(isProgramLive({ ...base, starts_on: "2026-11-10" }, today)).toBe(false);
  });
  it("inactive programs are not live", () => { expect(isProgramLive({ ...base, active: false }, today)).toBe(false); });
  it("new-only program does not apply to used", () => { expect(isProgramLive(base, today, "used")).toBe(false); });
  it("special rate applies only inside its term range", () => {
    expect(rateProgramFor([base], "r1", 60, today, "new")?.apr_pct).toBe(1.9);
    expect(rateProgramFor([base], "r1", 72, today, "new")).toBeNull();
  });
  it("a rebate cannot be used as a rate", () => {
    expect(rateProgramFor([{ ...base, kind: "rebate", amount: 1000 }], "r1", 48, today)).toBeNull();
  });
});
