import { describe, it, expect } from "vitest";
import { driveSetupSchema, reviewDriveSnapshot, selectDriveFile, mapImageUrls } from "./drive";

const setup = driveSetupSchema.parse({ dealershipId: "18e41ad9-fe06-407b-9533-d02c7c1830b9", provider: "DealerSync", folderId: "authorized_folder_123", providerDealerId: "HiLineMotors", consent: true, fullSnapshotConfirmed: true });
const now = Date.parse("2026-11-12T01:16:00Z");
const stamp = new Date(now).toISOString();
const csv = "DealerID,VIN,Stock,Year,Make,Model,Images\nHiLineMotors,1HGCM82633A004352,A1,2003,Honda,Accord,https://photos.example.com/a.jpg";
const existing = [{ vin: "1HGCM82633A004352", stock_number: "A1", price: null, status: "available" }];
const review = (text = csv, options = setup, rows = existing, time = stamp) => reviewDriveSnapshot(text, options, rows, time, now);

describe("DealerSync Drive snapshot protection", () => {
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
  it("requires consent and caps missing threshold at 25 percent", () => { expect(driveSetupSchema.safeParse({ ...setup, consent: false }).success).toBe(false); expect(driveSetupSchema.safeParse({ ...setup, maxMissingPercent: 26 }).success).toBe(false); });
});

describe("Drive exact file resolution", () => {
  const file = { id: "verified_csv_123", name: "dealersync-dealeriq.csv", parents: [setup.folderId], size: "100", modifiedTime: stamp, mimeType: "text/csv" };
  it("selects only exact filename and authorized folder", () => { expect(selectDriveFile([file], setup).id).toBe(file.id); expect(() => selectDriveFile([{ ...file, parents: ["wrong_folder"] }], setup)).toThrow(); });
  it("rejects ambiguous daily filename matches", () => { expect(() => selectDriveFile([file, { ...file, id: "duplicate_file_456" }], setup)).toThrow("Multiple"); });
  it("rejects shortcuts, empty files and Google native files", () => { expect(() => selectDriveFile([{ ...file, mimeType: "application/vnd.google-apps.shortcut" }], setup)).toThrow(); expect(() => selectDriveFile([{ ...file, size: "0" }], setup)).toThrow(); });
});