import { describe, expect, it } from "vitest";
import { absentInventoryVehicles, dealerScopeErrors, inventoryDiff, photoColumns } from "./review";

describe("Hiline import review", () => {
  it("requires exact HiLineMotors on every row when DealerID is supplied", () => {
    expect(dealerScopeErrors(["DealerID"], [["HiLineMotors"], ["hilinemotors"], ["OtherDealer"], [""]], "HiLineMotors").map(e => e.row)).toEqual([3, 4, 5]);
  });
  it("permits the authorized export without a provider dealer ID", () => {
    expect(dealerScopeErrors(["VIN", "Stock Number"], [["5UXTA6C01M9E36545", "E36545"]], "HiLineMotors")).toEqual([]);
  });
  it("counts price and explicit sold changes independently; absence never implies sold", () => {
    const existing = [{ vin: "5UXTA6C01M9E36545", stock_number: "E36545", price: 34998, status: "available" }, { vin: null, stock_number: "019588", price: 26998, status: "available" }];
    expect(inventoryDiff([{ row_number: 2, data: { vin: "5UXTA6C01M9E36545", price: 33998, status: "sold" } }], existing)).toEqual({ adds: 0, priceChanges: 1, statusChanges: 1, same: 0, conflicts: 0, notInFeed: 1 });
    expect(existing[1]?.status).toBe("available");
  });
  it("excludes duplicate and split VIN/stock conflicts from prospective changes", () => {
    const existing = [{ vin: "5UXTA6C01M9E36545", stock_number: "E36545", price: 34998, status: "available" }, { vin: "W1KWJ8DB6LG019588", stock_number: "019588", price: 26998, status: "available" }];
    const diff = inventoryDiff([{ row_number: 2, data: { vin: "5UXTA6C01M9E36545", stock_number: "019588" } }, { row_number: 3, data: { vin: "5UXTA6C01M9E36545", price: 1 } }], existing);
    expect(diff.conflicts).toBe(2); expect(diff.priceChanges).toBe(0); expect(diff.notInFeed).toBe(0);
  });
  it("identifies only the absent existing vehicle for a soft archive, including VIN or stock matches", () => {
    const existing = [
      { id: "vin-match", vin: "5UXTA6C01M9E36545", stock_number: "OLD", price: 1, status: "available" },
      { id: "stock-match", vin: null, stock_number: "019588", price: 2, status: "available" },
      { id: "absent", vin: null, stock_number: "ABSENT", price: 3, status: "available" },
    ];
    const rows = [{ row_number: 2, data: { vin: "5UXTA6C01M9E36545", stock_number: "NEW" } }, { row_number: 3, data: { stock_number: "019588" } }];
    expect(absentInventoryVehicles(rows, existing).map(vehicle => vehicle.id)).toEqual(["absent"]);
    expect(existing[2]?.status).toBe("available");
  });
  it("reports photo columns rather than pretending they were imported", () => {
    expect(photoColumns(["VIN", "Photo URLs", "Images", "Price"])).toEqual(["Photo URLs", "Images"]);
  });
});