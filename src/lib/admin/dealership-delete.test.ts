import { describe, it, expect } from "vitest";
import { dealershipConfirmCode, deleteConfirmationValid, restoreConfirmationValid } from "./access";
const a = "6eac590e-aaaa-4bbb-8ccc-000000000001", b = "6eac590f-aaaa-4bbb-8ccc-000000000002";
describe("dealership delete confirmation", () => {
  it("requires the exact 8-character short ID of the chosen dealership", () => {
    expect(dealershipConfirmCode(a)).toBe("6eac590e");
    expect(deleteConfirmationValid(a, "6eac590e")).toBe(true);
    expect(deleteConfirmationValid(a, " 6EAC590E ")).toBe(true);
  });
  it("a duplicate's ID or the name never confirms another dealership", () => {
    expect(deleteConfirmationValid(a, dealershipConfirmCode(b))).toBe(false);
    expect(deleteConfirmationValid(a, "Hiline Motors")).toBe(false);
    expect(deleteConfirmationValid(a, "")).toBe(false);
    expect(deleteConfirmationValid(a, "6eac590")).toBe(false);
  });
  it("restore requires typing RESTORE exactly", () => {
    expect(restoreConfirmationValid("RESTORE")).toBe(true);
    expect(restoreConfirmationValid("restore")).toBe(false);
  });
});
