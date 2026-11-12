import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { reviewInventorySnapshot } from "./snapshot";
const setup = { dealershipId: "00000000-0000-4000-8000-000000000001", provider: "DealerSync" as const, fileName: "dealersync-dealeriq.csv", format: "csv" as const, providerDealerId: "HiLineMotors", mapping: {}, imageColumn: "", minRows: 1, maxMissingPercent: 20, fullSnapshotConfirmed: true as const, consent: true as const, photosAuthorized: false };
const now = Date.parse("2026-11-12T03:00:00Z");
const csv = "DealerID,VIN,Stock,Year,Make,Model,Price\nHiLineMotors,1HGCM82633A004352,A1,2020,Honda,Accord,15000\nHiLineMotors,1FTFW1E50MFA00001,A2,2021,Ford,F-150,30000\n";
describe("shadow CSV check", () => {
  it("never writes inventory", () => {
    const r = reviewInventorySnapshot(csv, setup, [], "2026-11-11T10:35:29Z", now);
    expect(r.inventoryWritten).toBe(false); expect(r.totalRows).toBe(2);
  });
  it("holds another dealer's rows", () => {
    const r = reviewInventorySnapshot(csv.replace("HiLineMotors,1FT", "OtherDealer,1FT"), setup, [], "2026-11-11T10:35:29Z", now);
    expect(r.snapshotValidated).toBe(false);
  });
  it("holds duplicate VINs", () => {
    const r = reviewInventorySnapshot(csv + "HiLineMotors,1HGCM82633A004352,A3,2020,Honda,Accord,15000\n", setup, [], "2026-11-11T10:35:29Z", now);
    expect(r.duplicates).toBeGreaterThan(0); expect(r.snapshotValidated).toBe(false);
  });
  it("component has no write calls", () => {
    const src = readFileSync("src/components/feeds/ShadowCsvCheck.tsx", "utf8");
    expect(src).not.toMatch(/\.(insert|update|upsert|delete|rpc)\(|storage|fetch\(/);
  });
});
