import { describe, expect, it } from "vitest";
import { vehicleQrState } from "./vehicle-qr";

describe("vehicle QR availability", () => {
  it("is blocked while the public address is not live", () => {
    const s = vehicleQrState("abc12345", false);
    expect(s.kind).toBe("blocked");
    if (s.kind === "blocked") expect(s.plannedUrl).toBe("https://newlook.dealeriq.co/v/abc12345?src=qr");
  });
  it("encodes the exact vehicle token once live", () => {
    expect(vehicleQrState("abc12345", true)).toEqual({ kind: "ready", url: "https://newlook.dealeriq.co/v/abc12345?src=qr" });
  });
  it("never uses preview or editor hosts", () => {
    expect(vehicleQrState("abc12345", true, "https://id-preview--x.lovable.app").kind).toBe("blocked");
  });
  it("blocks invalid tokens", () => {
    expect(vehicleQrState("BAD TOKEN", true).kind).toBe("blocked");
  });
});
