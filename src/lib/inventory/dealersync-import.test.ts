import { describe, expect, it } from "vitest";
import { prepareDealerSyncImport, sameDealerSyncDiff, vehicleBackupFingerprint } from "./dealersync-import";

const existing = [
  ...Array.from({ length: 19 }, (_, i) => ({ vin: null, stock_number: `S${String(i + 1).padStart(3, "0")}`, price: 1000 + i, status: "available" })),
  { vin: null, stock_number: "ABSENT", price: 9000, status: "available" },
];
const rows = Array.from({ length: 233 }, (_, i) => {
  const stock = `S${String(i + 1).padStart(3, "0")}`;
  const price = i < 2 ? 5000 + i : 1000 + i;
  return [stock, String(price), "HiLineMotors"];
});
const fileText = ["Stock Number,Price,DealerID", ...rows.map(row => row.join(","))].join("\n");
const input = { fileName: "dealersync-dealeriq.csv", fileText, mapping: { stock_number: 0, price: 1 } };

describe("owner DealerSync import preparation", () => {
  it("matches the owner's 233-row comparison and uses a full snapshot without mutating the preview records", () => {
    const prepared = prepareDealerSyncImport(input, existing);
    expect(prepared.rows).toHaveLength(233);
    expect(prepared.diff).toEqual({ adds: 214, priceChanges: 2, statusChanges: 0, same: 17, conflicts: 0, notInFeed: 1 });
    expect(prepared.mode).toBe("snapshot");
    expect(existing[19]).toMatchObject({ stock_number: "ABSENT", status: "available" });
    expect(prepared.mappingByHeader).toEqual({ stock_number: "Stock Number", price: "Price" });
  });

  it("requires an unambiguous provider DealerID", () => {
    expect(() => prepareDealerSyncImport({...input,fileText:"Stock Number,Price\nS001,1000"},existing)).toThrow("DealerID");
    expect(() => prepareDealerSyncImport({...input,fileText:"Stock Number,Price,DealerID,Dealer_ID\nS001,1000,HiLineMotors,HiLineMotors"},existing)).toThrow("DealerID");
  });
  it("rejects mixed rooftops instead of importing another store", () => {
    const mixed = fileText.replace("S001,5000,HiLineMotors", "S001,5000,OtherStore");
    expect(() => prepareDealerSyncImport({ ...input, fileText: mixed }, existing)).toThrow("DealerID");
  });

  it("rejects duplicate identities and stale owner comparisons", () => {
    const duplicate = `${fileText}\nS233,1232,HiLineMotors`;
    expect(() => prepareDealerSyncImport({ ...input, fileText: duplicate }, existing)).toThrow("valid and unique");
    const prepared = prepareDealerSyncImport(input, existing);
    expect(sameDealerSyncDiff(prepared.diff, { ...prepared.diff, adds: 213 })).toBe(false);
  });

  it("does not create a photo mapping from source URL columns", () => {
    const prepared = prepareDealerSyncImport(input, existing);
    expect(Object.keys(prepared.mappingByHeader)).not.toContain("photos");
    expect(prepared.mode).toBe("snapshot");
  });

  it("creates a stable full-record backup checksum regardless of object key order", async () => {
    expect(await vehicleBackupFingerprint([{ id: "v1", status: "available", price: 1000 }]))
      .toBe(await vehicleBackupFingerprint([{ price: 1000, id: "v1", status: "available" }]));
    expect(await vehicleBackupFingerprint([{ id: "v1", status: "available" }]))
      .not.toBe(await vehicleBackupFingerprint([{ id: "v1", status: "hidden" }]));
  });
});
