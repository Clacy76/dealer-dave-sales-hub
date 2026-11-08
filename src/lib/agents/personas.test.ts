import { describe, it, expect } from "vitest";
import { buildInstructions, CLOSER, friendlyAiError } from "./personas.server";

describe("ported Closer persona", () => {
  it("always carries the no-financing-promise and no-sending rules", () => {
    const s = buildInstructions(CLOSER, null);
    expect(s).toContain("Never promise financing");
    expect(s).toContain("You never contact customers yourself");
  });
  it("tailors to the dealership profile", () => {
    expect(buildInstructions(CLOSER, { name: "Hiline Motors", dealer_type: "used", website: null, default_language: "es", timezone: null })).toContain("Dealership: Hiline Motors");
  });
  it("maps credit errors to a friendly message", () => {
    expect(friendlyAiError("payment_required 402")).toMatch(/credits/);
  });
});
