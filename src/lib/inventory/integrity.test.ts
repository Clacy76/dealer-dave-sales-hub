import { describe, it, expect } from "vitest";
import { vinIntegrity, inventoryAdvisories } from "./integrity";
describe("read-only VIN advisories", () => {
  it("detects uploaded Ford year mismatch and invalid check digit without changing facts", () => {
    expect(vinIntegrity("1FTFW1E50PFA10001", 2024)).toEqual({ format: true, checksum: false, yearMismatch: true });
  });
  it("checksum-valid sample does not mean issued real inventory", () => {
    expect(vinIntegrity("W1KAF4HB5PR100008", 2023)).toEqual({ format: true, checksum: true, yearMismatch: false });
  });
  it("detects older Honda VIN year mismatch", () => {
    expect(vinIntegrity("1HGCM82633A004352", 2021).yearMismatch).toBe(true);
  });
  it("leaves input intact and warns rather than changing import status", () => {
    const rows = [{ row_number: 2, data: { vin: "1FTFW1E50PFA10001", year: 2024 } }];
    expect(inventoryAdvisories(rows)).toHaveLength(2);
    expect(rows[0]?.data.year).toBe(2024);
  });
});