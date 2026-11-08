import { describe, it, expect } from "vitest";
import { safeTarget, isQrToken } from "./safe-target";
describe("permanent QR redirect safety", () => {
  it("follows a verified https destination", () => expect(safeTarget("https://dealer.example.com/v/123")).toBe("https://dealer.example.com/v/123"));
  it("refuses http, javascript and credential URLs", () => {
    expect(safeTarget("http://dealer.example.com/v/1")).toBeNull();
    expect(safeTarget("javascript:alert(1)")).toBeNull();
    expect(safeTarget("https://user:pw@dealer.example.com/")).toBeNull();
  });
  it("only accepts token-shaped values", () => {
    expect(isQrToken("a1b2c3d4e5f60718")).toBe(true);
    expect(isQrToken("../admin")).toBe(false);
  });
});
