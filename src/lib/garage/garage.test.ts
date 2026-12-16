import { describe, expect, it } from "vitest";
import { canReopen, cleanNote, garageError, garagePrice, GARAGE_COPY, readGarageRows, rememberPendingSave, takePendingSave } from "./garage";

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
});
