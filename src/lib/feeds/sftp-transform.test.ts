import { describe, expect, it } from "vitest";
import { transformSftpPreview } from "./sftp-transform";
describe("SFTP uses CSV transformation", () => {
  it("normalizes VIN and stock and converts price and year using the CSV pipeline", () => {
    const result = transformSftpPreview('VIN,Stock,Year,Price\n1hgcm82633a004352,a1,2021,"$24,995"', {});
    expect(result.valid).toBe(1);
    expect(result.transformedSample[0]?.data).toMatchObject({ vin: "1HGCM82633A004352", stock_number: "A1", year: 2021, price: 24995 });
  });
  it("applies an explicitly edited mapping before transformation", () => {
    const result = transformSftpPreview("Identifier,Ref,Cost\n1HGCM82633A004352,A1,19000", { vin: "Identifier", stock_number: "Ref", price: "Cost" });
    expect(result.transformedSample[0]?.data.price).toBe(19000);
  });
  it("does not treat invalid VINs as importable", () => {
    const result = transformSftpPreview("VIN,Stock\nINVALID,A1", {});
    expect(result.valid).toBe(0); expect(result.errorCount).toBeGreaterThan(0);
  });
});