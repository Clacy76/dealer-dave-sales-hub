import { describe, it, expect } from "vitest";
import { snapshotSetupSchema, reviewInventorySnapshot, mapImageUrls, resolvePhotoColumn } from "./snapshot";

const setup = snapshotSetupSchema.parse({ dealershipId: "18e41ad9-fe06-407b-9533-d02c7c1830b9", provider: "DealerSync", providerDealerId: "HiLineMotors", consent: true, fullSnapshotConfirmed: true });
const now = Date.parse("2026-11-12T01:16:00Z");
const stamp = new Date(now).toISOString();
const csv = "DealerID,VIN,Stock,Year,Make,Model,Images\nHiLineMotors,1HGCM82633A004352,A1,2003,Honda,Accord,https://photos.example.com/a.jpg";
const existing = [{ vin: "1HGCM82633A004352", stock_number: "A1", price: null, status: "available" }];
const review = (text = csv, options = setup, rows = existing, time = stamp) => reviewInventorySnapshot(text, options, rows, time, now);

describe("DealerSync direct snapshot protection", () => {
  it("prefers the exact Photo Url List header, preserves explicit mappings and never guesses vAuto", () => {
    expect(resolvePhotoColumn(["Photo Count", "Photo Url List"], "DealerSync")).toBe("Photo Url List");
    expect(resolvePhotoColumn(["Photo Url List", "Images"], "DealerSync", "Images")).toBe("Images");
    expect(resolvePhotoColumn(["Photo Url List"], "vAuto")).toBe("");
  });
  it("keeps all 87 pipe-delimited images in their original gallery order", () => {
    const urls = Array.from({ length: 87 }, (_, i) => `https://images.dealersync.com/${i}.jpg`);
    expect(mapImageUrls(urls.join("|"))).toEqual({ urls, rejected: 0 });
  });
  it("accepts exactly 100 photos per vehicle", () => {
    expect(mapImageUrls(Array.from({ length: 100 }, (_, i) => `https://images.dealersync.com/${i}.jpg`).join("|")).urls).toHaveLength(100);
  });
  it("counts a synthetic 237-row / 12735-image snapshot and reconciles 233 old rows without writing", () => {
    // Synthetic identities and paths, not the unavailable November 15 source file.
    const rows = Array.from({ length: 237 }, (_, i) => ({ vin: `1HGCM8263${String(i).padStart(8, "0")}`, stock_number: `TEST${i}`, price: null, status: "available" }));
    const text = "DealerId,VIN,Stock,Year,Make,Model,Photo Url List\n" + rows.map((r, i) => {
      const count = i === 0 ? 36 : i === 1 ? 87 : i < 161 ? 54 : 53;
      return `HiLineMotors,${r.vin},${r.stock_number},2003,Honda,Accord,${Array.from({ length: count }, (_, j) => `https://images.dealersync.com/test-${i}/${j}.jpg`).join("|")}`;
    }).join("\n");
    const r = review(text, { ...setup, photosAuthorized: true }, rows.slice(0, 233));
    expect(r.totalRows).toBe(237); expect(r.validRows).toBe(237); expect(r.photoUrls).toBe(12735);
    expect(r.diff).toMatchObject({ adds: 4, same: 233, notInFeed: 0, conflicts: 0 });
    expect(r.photoMappings).toHaveLength(237); expect(r.snapshotValidated).toBe(true);
    expect(r.inventoryWritten).toBe(false); expect(r.photosImported).toBe(false);
  });
  it("preserves 54 gallery URLs instead of truncating at 40", () => {
    const urls = Array.from({length:54},(_,i)=>`https://images.dealersync.com/${i}`);
    expect(mapImageUrls(JSON.stringify(urls))).toEqual({urls,rejected:0});
    expect(mapImageUrls(urls.join(","))).toEqual({urls,rejected:0});
  });
  it("rejects an oversized gallery without silently dropping items", () => {
    expect(mapImageUrls(Array.from({length:101},(_,i)=>`https://images.dealersync.com/${i}`).join("|"))).toEqual({urls:[],rejected:101});
  });
  it("validates a full HiLine snapshot without changing inventory", () => { const r = review(); expect(r.snapshotValidated).toBe(true); expect(r.inventoryWritten).toBe(false); expect(r.missingAction).toBe("review_only"); expect(existing[0]?.vin).toBe("1HGCM82633A004352"); });
  it("rejects another rooftop even with valid vehicles", () => { expect(review(csv.replace("HiLineMotors", "OtherDealer")).snapshotValidated).toBe(false); });
  it("requires exact dealer identity rather than guessing from folder", () => { expect(review(csv.replace("DealerID", "Provider")).blockers).toContain("An exact DealerID column is required before automatic import."); });
  it("blank and header-only CSV cannot propose mass deletion", () => { expect(() => review("")).toThrow(); expect(() => review("DealerID,VIN")).toThrow(); });
  it("blocks duplicate VIN or stock instead of silently choosing a row", () => { const r = review(csv + "\nHiLineMotors,1HGCM82633A004352,A2,2003,Honda,Accord,"); expect(r.duplicates).toBe(1); expect(r.snapshotValidated).toBe(false); });
  it("rejects uneven row widths and invalid rows", () => { expect(review(csv + "\nHiLineMotors,bad").snapshotValidated).toBe(false); });
  it("holds when 50 percent are missing with the configured 20 percent threshold", () => { const r = review(csv, setup, [...existing, { vin: "2HGCM82633A004353", stock_number: "A2", price: null, status: "available" }]); expect(r.missingPercent).toBe(50); expect(r.snapshotValidated).toBe(false); });
  it("rejects stale daily deliveries after 36 hours", () => { expect(review(csv, setup, existing, new Date(now - 37 * 3600_000).toISOString()).snapshotValidated).toBe(false); });
  it("requires configured minimum rows", () => { expect(review(csv, { ...setup, minRows: 2 }).snapshotValidated).toBe(false); });
  it("detects VIN and stock colliding with different stored vehicles", () => { const r = review(csv, setup, [...existing, { vin: "2HGCM82633A004353", stock_number: "A1", price: null, status: "available" }]); expect(r.diff.conflicts).toBe(1); expect(r.snapshotValidated).toBe(false); });
  it("keeps photo URL mapping separate from approved storage photos", () => { const r = review(csv, { ...setup, imageColumn: "Images", photosAuthorized: true }); expect(r.photoUrls).toBe(1); expect(r.photoMappings[0]?.urls).toEqual(["https://photos.example.com/a.jpg"]); expect(r.photosImported).toBe(false); });
  it("rejects unsafe or credential-bearing photo URLs without fetching", () => { expect(mapImageUrls("http://host/a|https://10.0.0.1/a|https://user:pass@photos.example.com/a|https://photos.example.com/a?token=secret").rejected).toBe(4); });
  it("requires consent and caps missing threshold at 25 percent", () => { expect(snapshotSetupSchema.safeParse({ ...setup, consent: false }).success).toBe(false); expect(snapshotSetupSchema.safeParse({ ...setup, maxMissingPercent: 26 }).success).toBe(false); });
});

