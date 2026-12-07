import { describe, expect, it } from "vitest";
import { CARFAX_MAX_BYTES, canAttachCarfax, carfaxFileError, carfaxStoragePath, hasPdfSignature } from "./carfax";

const pdf = { name: "carfax.pdf", size: 1024, type: "application/pdf" };

describe("CARFAX vehicle and file rules", () => {
  it("allows reports only on used and certified vehicles", () => {
    expect(canAttachCarfax("used")).toBe(true);
    expect(canAttachCarfax("cpo")).toBe(true);
    expect(canAttachCarfax("new")).toBe(false);
  });

  it("accepts a PDF up to exactly 20 MB", () => {
    expect(carfaxFileError(pdf)).toBeNull();
    expect(carfaxFileError({ ...pdf, size: CARFAX_MAX_BYTES })).toBeNull();
    expect(carfaxFileError({ ...pdf, size: CARFAX_MAX_BYTES + 1 })).toMatch("20 MB");
  });

  it("rejects empty, non-PDF and misleadingly named files", () => {
    expect(carfaxFileError({ ...pdf, size: 0 })).toMatch("empty");
    expect(carfaxFileError({ ...pdf, name: "carfax.txt" })).toMatch("PDF");
    expect(carfaxFileError({ ...pdf, type: "text/plain" })).toMatch("PDF");
    expect(hasPdfSignature(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]))).toBe(true);
    expect(hasPdfSignature(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x00]))).toBe(false);
  });

  it("binds every private file path to its dealership, vehicle and report", () => {
    expect(carfaxStoragePath("dealer-1", "vehicle-2", "report-3")).toBe("dealer-1/vehicle-2/report-3.pdf");
  });
});
