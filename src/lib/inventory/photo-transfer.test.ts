import { describe, expect, it } from "vitest";
import { canonicalDealerSyncPhoto, PHOTO_TRANSFER_LIMITS, preparePhotoTransfer, PRIVATE_PHOTO_IMPORT_ENABLED } from "./photo-transfer";
import { HILINE_PHOTO_DEALERSHIP as id } from "./photo-csv";
const existing = [{ id: "vehicle-1", dealership_id: id, vin: null, stock_number: "A1" }];
const csv = (urls: string, dealer = "HiLineMotors") => `DealerID,Stock #,Photo Url List\n${dealer},A1,${urls}`;
describe("private HiLine photo transfer preparation", () => {
  it("rejects a stale stock number even when VIN matches", async () => {
    await expect(preparePhotoTransfer("DealerID,VIN,Stock #,Photo Url List\nHiLineMotors,1HGCM82633A004352,B2,https://images.dealersync.com/a", ["Photo Url List"], [{ id: "vehicle-1", dealership_id: id, stock_number: "A1", vin: "1HGCM82633A004352" }], id)).rejects.toThrow(/identity conflict/);
  });
  it("rejects incomplete photo rows", async () => {
    await expect(preparePhotoTransfer("DealerID,Stock #,Photo Url List\nHiLineMotors,A1", ["Photo Url List"], existing, id)).rejects.toThrow(/Incomplete/);
  });
  it("deduplicates per vehicle/source URL and preserves source order without writes", async () => {
    const before = JSON.stringify(existing);
    const r = await preparePhotoTransfer(csv("https://images.dealersync.com/a|https://images.dealersync.com/a|https://images.dealersync.com/b"), ["Photo Url List"], existing, id);
    expect(r.itemCount).toBe(2); expect(r.items.map(i => i.ordinal)).toEqual([0, 1]);
    expect(r.items[0]?.sourceHash).toMatch(/^[a-f0-9]{64}$/); expect(JSON.stringify(existing)).toBe(before);
    expect((await preparePhotoTransfer(csv("https://images.dealersync.com/a"), ["Photo Url List"], existing, id)).items[0]?.sourceHash).toBe(r.items[0]?.sourceHash);
  });
  it.each(["http://images.dealersync.com/a", "https://images.dealersync.com.evil.test/a", "https://localhost/a", "https://127.0.0.1/a", "https://u:p@images.dealersync.com/a", "https://images.dealersync.com:444/a", "//images.dealersync.com/a", "https://images.dealersync.com/a#fragment"])("rejects unsafe source %s", url => {
    expect(() => canonicalDealerSyncPhoto(url)).toThrow();
  });
  it("blocks other dealerships and mixed provider identity", async () => {
    await expect(preparePhotoTransfer(csv(""), ["Photo Url List"], existing, "other")).rejects.toThrow(/HiLine-only/);
    await expect(preparePhotoTransfer(csv("", "Other"), ["Photo Url List"], existing, id)).rejects.toThrow(/DealerID/);
    await expect(preparePhotoTransfer(csv("https://images.dealersync.com/a"), ["Photo Url List"], [{ ...existing[0], id: "other-vehicle", dealership_id: "other", vin: null, stock_number: "A1" }], id)).rejects.toThrow(/Unmatched/);
  });
  it("blocks excess photos without truncation and caps batch concurrency at six", async () => {
    expect(PHOTO_TRANSFER_LIMITS.batch).toBe(6); expect(PHOTO_TRANSFER_LIMITS.perVehicle).toBe(100);
    await expect(preparePhotoTransfer(csv(Array.from({length:101}, (_, i) => `https://images.dealersync.com/${i}`).join("|")), ["Photo Url List"], existing, id)).rejects.toThrow(/100 photos/);
  });
  it("keeps real import disabled pending independently verified prerequisites", () => { expect(PRIVATE_PHOTO_IMPORT_ENABLED).toBe(false); });
});