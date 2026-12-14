import { describe, expect, it } from "vitest";
import { isFeaturedOnSalesBoard } from "./board-visibility";
import { tally } from "./tally";

describe("sales board setup-account visibility", () => {
  const curtis = "4a508e6d-3ed0-4925-aeb5-a5e884668d4f";
  const will = "75af459b-d9f4-4e31-9488-f2d699ebc515";

  it("hides Curtis from featured salesperson and goal lineups", () => {
    expect(isFeaturedOnSalesBoard(curtis)).toBe(false);
  });
  it("hides Will from featured salesperson and goal lineups", () => {
    expect(isFeaturedOnSalesBoard(will)).toBe(false);
  });
  it("keeps other staff visible without matching names or roles", () => {
    expect([curtis, will, "another-owner", "consultant"].filter(isFeaturedOnSalesBoard))
      .toEqual(["another-owner", "consultant"]);
  });
  it("keeps historical store units while hiding setup-account rows", () => {
    const result = tally([
      { id: "historical", date: new Date(2026, 11, 1).toISOString(), credited: [curtis] },
      { id: "sale", date: new Date(2026, 11, 2).toISOString(), credited: ["consultant"] },
    ], 2026, 11);
    expect([...result.byPerson.keys()].filter(isFeaturedOnSalesBoard)).toEqual(["consultant"]);
    expect(result.store).toBe(2);
  });
});