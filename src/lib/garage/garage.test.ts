import { describe, expect, it } from "vitest";
import { askDavePath, comparePair, filterGarage, garageInitials, toggleCompare, canReopen, cleanNote, garageError, garagePrice, GARAGE_COPY, readGarageRows, rememberPendingSave, takePendingSave } from "./garage";

const row = { id: "11111111-1111-4111-8111-111111111111", token: "aaaaaaaaaaaaaaa1", saved_at: "2026-12-16T10:00:00Z", notes: "n", dealer: "Store", title: "2025 Car", stock: "S1", state: "available" };

describe("my garage", () => {
  it("reads saved cars and drops rows with a bad id, link code or unknown status", () => {
    const rows = readGarageRows([row, { ...row, id: "x" }, { ...row, token: "../etc" }, { ...row, state: "mystery" }, null]);
    expect(rows).toEqual([{ id: row.id, token: row.token, savedAt: row.saved_at, notes: "n", dealer: "Store", title: "2025 Car", stock: "S1", state: "available" }]);
    expect(readGarageRows({})).toEqual([]);
  });
  it("shows a price only while the car is available", () => {
    expect(garagePrice("available", 21500)).toBe(21500);
    expect(garagePrice("sold", 21500)).toBeNull();
    expect(garagePrice("unavailable", 21500)).toBeNull();
    expect(garagePrice("available", null)).toBeNull();
  });
  it("offers reopening for every car whose listing still exists, including sold ones", () => {
    expect(canReopen("available")).toBe(true); expect(canReopen("sold")).toBe(true); expect(canReopen("removed")).toBe(false);
  });
  it("accepts notes up to 2,000 characters", () => {
    expect(cleanNote("  hi  ")).toBe("hi"); expect(cleanNote("x".repeat(2000))).toHaveLength(2000); expect(cleanNote("x".repeat(2001))).toBeNull();
  });
  it("passes through only the garage's own refusals", () => {
    expect(garageError("Your garage is full. Remove a vehicle to save another", "f")).toMatch(/full/);
    expect(garageError('relation "vehicles" does not exist', "fallback")).toBe("fallback");
  });
  it("keeps a chosen car for one use only and ignores a malformed one", () => {
    rememberPendingSave("aaaaaaaaaaaaaaa1", "2025 Car");
    expect(takePendingSave()).toEqual({ token: "aaaaaaaaaaaaaaa1", title: "2025 Car" }); expect(takePendingSave()).toBeNull();
    sessionStorage.setItem("dealeriq.garage.pending", JSON.stringify({ token: "../../x", title: "t" })); expect(takePendingSave()).toBeNull();
    rememberPendingSave("BAD TOKEN", "t"); expect(takePendingSave()).toBeNull();
  });
  it("has Spanish wording for every English entry", () => { expect(Object.keys(GARAGE_COPY.es).sort()).toEqual(Object.keys(GARAGE_COPY.en).sort()); });

  it("builds header initials from the account name, otherwise the email", () => {
    expect(garageInitials("jane q doe", "x@example.com")).toBe("JD");
    expect(garageInitials("Cher", "x@example.com")).toBe("C");
    expect(garageInitials(undefined, "shopper@example.com")).toBe("S");
    expect(garageInitials(null, null)).toBe("");
  });

  it("opens D.A.V.E. with only the car's public link code", () => {
    expect(askDavePath("aaaaaaaaaaaaaaa1")).toBe("/v/aaaaaaaaaaaaaaa1#daive-chat");
  });

  it("searches saved cars by title, stock and dealership but never by note", () => {
    const cards = [{ id: "a", title: "2024 Volkswagen Atlas", stock: "A100", dealer: "North Store", notes: "tiguan maybe" }, { id: "b", title: "2023 Volkswagen Tiguan", stock: "T200", dealer: "South Store", notes: "" }];
    expect(filterGarage(cards, "tiguan").map((c) => c.id)).toEqual(["b"]);
    expect(filterGarage(cards, "volkswagen north").map((c) => c.id)).toEqual(["a"]);
    expect(filterGarage(cards, "t200").map((c) => c.id)).toEqual(["b"]);
    expect(filterGarage(cards, "  ")).toHaveLength(2);
  });

  it("compares both cars when two are saved and exactly the chosen two otherwise", () => {
    const three = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(comparePair(three.slice(0, 2), [])?.map((c) => c.id)).toEqual(["a", "b"]);
    expect(comparePair(three, ["c"])).toBeNull();
    expect(comparePair(three, ["c", "a"])?.map((c) => c.id)).toEqual(["a", "c"]);
    expect(comparePair(three.slice(0, 1), ["a"])).toBeNull();
    expect(toggleCompare(["a", "b"], "c")).toEqual(["a", "b"]);
    expect(toggleCompare(["a", "b"], "a")).toEqual(["b"]);
    expect(toggleCompare(["a"], "c")).toEqual(["a", "c"]);
  });
});
