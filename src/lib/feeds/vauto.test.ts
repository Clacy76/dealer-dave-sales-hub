import { describe, expect, it, vi } from "vitest";
import { parseFeed } from "./parse";
import { reviewInventorySnapshot, snapshotSetupSchema } from "./snapshot";
import { prepareDirectReceipt } from "./direct-stage.server";
import { receivePreparedReceipt, type DurableReceipt, type StagedFeedStore } from "./staged-ingest.server";
import { activationRecord, headerFingerprint } from "./staged";
import { webhookSignature } from "./security";
import { providerRequest, reviewAuthorizedFile, setupSchema } from "@/lib/onboarding/workflow";

// Synthetic fixture fields only: these are not represented as vAuto's actual schema or provider IDs.
const dealer = "18e41ad9-fe06-407b-9533-d02c7c1830b9";
const otherDealer = "33333333-3333-4333-8333-333333333333";
const source = { id: "11111111-2222-4333-8444-555555555555", dealershipId: dealer, activeCredential: true };
const now = 1_800_000_000;
const modified = new Date(now * 1000).toISOString();
const xml = `<vehicles><vehicle><DealerID>TEST-ROOFTOP-A</DealerID><VIN>1HGCM82633A004352</VIN><Stock>A1</Stock><Year>2003</Year><Make>Honda</Make><Model>Accord</Model><Price>15000</Price><Photos>https://img.example/car.jpg</Photos></vehicle><vehicle><DealerID>TEST-ROOFTOP-A</DealerID><VIN>2HGCM82633A004353</VIN><Stock>A2</Stock><Year>2004</Year><Make>Honda</Make><Model>Civic</Model><Price>16000</Price><Photos>https://img.example/car2.jpg</Photos></vehicle></vehicles>`;
const headers = ["DealerID", "VIN", "Stock", "Year", "Make", "Model", "Price", "Photos"];
const mapping = { vin: "VIN", stock_number: "Stock", year: "Year", make: "Make", model: "Model", price: "Price" };
const setup = (dealershipId = dealer) => snapshotSetupSchema.parse({
  dealershipId, provider: "vAuto", providerDealerId: "TEST-ROOFTOP-A", fileName: "authorized-sample.xml", format: "xml",
  mapping, imageColumn: "Photos", minRows: 1, maxMissingPercent: 20, fullSnapshotConfirmed: true, consent: true, photosAuthorized: true,
});

async function prepared(body = xml) {
  const timestamp = String(now);
  const request = new Request(`https://receiver.example/api/public/feeds/${source.id}`, { method: "POST", body, headers: {
    "content-type": "application/xml; charset=utf-8", "x-dealeriq-timestamp": timestamp,
    "x-dealeriq-delivery": "vauto-test-0001", "x-dealeriq-signature": await webhookSignature("fixture-only", timestamp, body),
  } });
  return prepareDirectReceipt(request, source, "fixture-only", now, "xml");
}

describe("provider-neutral vAuto preparation with synthetic XML", () => {
  it("maps and dry-runs XML with photo provenance but no writes or fetches", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const result = reviewInventorySnapshot(xml, setup(), [], modified, now * 1000);
    expect(result.snapshotValidated).toBe(true); expect(result.validRows).toBe(2); expect(result.photoUrls).toBe(2);
    expect(result.photosImported).toBe(false); expect(result.inventoryWritten).toBe(false); expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
  it("holds mixed or missing rooftop IDs", () => {
    expect(reviewInventorySnapshot(xml.replaceAll("TEST-ROOFTOP-A", "OTHER-ROOFTOP"), setup(), [], modified, now * 1000).snapshotValidated).toBe(false);
    expect(() => reviewAuthorizedFile(xml, "DIFFERENT-ROOFTOP")).toThrow(/DealerID/);
  });
  it("holds duplicate VINs across the complete snapshot", () => {
    const duplicate = xml.replace("2HGCM82633A004353", "1HGCM82633A004352");
    expect(reviewInventorySnapshot(duplicate, setup(), [], modified, now * 1000).snapshotValidated).toBe(false);
  });
  it("signs exact XML bytes into a dealer/source-specific .xml receipt", async () => {
    const result = await prepared();
    expect(result.bytes).toEqual(new TextEncoder().encode(xml));
    expect(result.receipt.objectPath).toBe(`${dealer}/${source.id}/vauto-test-0001/${result.receipt.contentSha256}.xml`);
  });
  it("runs the same staged commit path with dealer-scoped reads and one import", async () => {
    const p = await prepared();
    expect(parseFeed(p.text, "xml").headers).toEqual(headers);
    const activation = activationRecord({
      sourceId: source.id, dealershipId: dealer, provider: "vAuto", providerDealerId: "TEST-ROOFTOP-A",
      fileName: "authorized-sample.xml", format: "xml", headers, mapping, imageColumn: "Photos",
      minRows: 1, maxMissingPercent: 20, fullSnapshotConfirmed: true, consent: true, photosAuthorized: true,
      headerSha256: await headerFingerprint(headers), active: true, reviewedBy: source.id, reviewedAt: modified,
    });
    const receipt: DurableReceipt = { ...p.receipt, id: "22222222-2222-4333-8444-555555555555", status: "reserved", attempts: 0 };
    const commit = vi.fn(async () => "33333333-2222-4333-8444-555555555555");
    const existing = vi.fn(async (id: string) => { expect(id).toBe(dealer); return []; });
    const store: StagedFeedStore = {
      reserve: vi.fn(async () => ({ ...receipt })), putAndVerify: vi.fn(async () => {}),
      finalize: vi.fn(async (): Promise<DurableReceipt> => ({ ...receipt, status: "stored" })),
      claim: vi.fn(async (): Promise<DurableReceipt> => ({ ...receipt, status: "processing", leaseToken: "lease", attempts: 1 })),
      activation: vi.fn(async () => activation), existing, hold: vi.fn(async () => {}), fail: vi.fn(async () => {}), commit,
    };
    const result = await receivePreparedReceipt(p, new Date().toISOString(), store);
    expect(store.hold).not.toHaveBeenCalled();
    expect(result.status).toBe("imported");
    expect(existing).toHaveBeenCalledWith(dealer); expect(existing).not.toHaveBeenCalledWith(otherDealer); expect(commit).toHaveBeenCalledTimes(1);
  });
  it("prepares a per-rooftop partner request without claiming API access or a known schema", () => {
    const input = setupSchema.parse({ dealershipId: dealer, legalEntity: "Example Dealer LLC", signer: "Test Signer", title: "Owner", signerEmail: "owner@example.com", provider: "vAuto", providerDealerId: "TEST-ROOFTOP-A", path: "provider_request", transport: "webhook_push", format: "xml", scopeConfirmed: true, photosAuthorized: false, publishPrices: false });
    const letter = providerRequest("Example Dealer", input);
    expect(letter).toContain("Example Dealer"); expect(letter).toContain("Each rooftop requires a separate release");
    expect(letter).toContain("No direct API permission"); expect(letter).toContain("PREPARED ONLY — NOT SUBMITTED");
    expect(letter).toContain("CSV or XML only"); expect(letter).not.toContain("Raw UTF-8 CSV; Content-Type");
  });
});
