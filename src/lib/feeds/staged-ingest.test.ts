import { describe, expect, it, vi } from "vitest";
import { prepareDirectReceipt } from "./direct-stage.server";
import { receivePreparedReceipt, type DurableReceipt, type StagedFeedStore } from "./staged-ingest.server";
import { activationRecord, headerFingerprint, type StagedReviewInput } from "./staged";
import { webhookSignature } from "./security";

const dealer = "18e41ad9-fe06-407b-9533-d02c7c1830b9";
const source = { id: "11111111-2222-4333-8444-555555555555", dealershipId: dealer, activeCredential: true };
const now = 1_800_000_000;
const csv = "DealerID,VIN,Stock,Year,Make,Model,Price,Photos\nHiLineMotors,1HGCM82633A004352,A1,2003,Honda,Accord,15000,https://img.example/car.jpg\n";
const existing = [{ vin: "1HGCM82633A004352", stock_number: "A1", price: 14000, status: "available" }];

async function prepared(body = csv, delivery = "daily-0001") {
  const timestamp = String(now);
  const request = new Request(`https://receiver.example/api/public/feeds/${source.id}`, { method: "POST", body, headers: {
    "content-type": "text/csv; charset=utf-8", "x-dealeriq-timestamp": timestamp,
    "x-dealeriq-delivery": delivery, "x-dealeriq-signature": await webhookSignature("fixture-only", timestamp, body),
  } });
  return prepareDirectReceipt(request, source, "fixture-only", now);
}

async function fixture(body = csv) {
  const p = await prepared(body);
  const headers = ["DealerID", "VIN", "Stock", "Year", "Make", "Model", "Price", "Photos"];
  const review: StagedReviewInput = {
    sourceId: source.id, dealershipId: dealer, provider: "DealerSync", providerDealerId: "HiLineMotors",
    fileName: "dealersync-dealeriq.csv", format: "csv", headers,
    mapping: { vin: "VIN", stock_number: "Stock", year: "Year", make: "Make", model: "Model", price: "Price" },
    imageColumn: "Photos", minRows: 1, maxMissingPercent: 20, fullSnapshotConfirmed: true, consent: true, photosAuthorized: false,
  };
  const activation = activationRecord({ ...review, headerSha256: await headerFingerprint(headers), active: true, reviewedBy: source.id, reviewedAt: new Date(now * 1000).toISOString() });
  const receipt: DurableReceipt = { ...p.receipt, id: source.id.replace(/1/g, "2"), status: "reserved", attempts: 0 };
  const commit = vi.fn(async (_input: Parameters<StagedFeedStore["commit"]>[0]) => "33333333-2222-4333-8444-555555555555");
  const hold = vi.fn(async () => {});
  const store: StagedFeedStore = {
    reserve: vi.fn(async (): Promise<DurableReceipt> => ({ ...receipt })),
    putAndVerify: vi.fn(async () => {}), finalize: vi.fn(async (): Promise<DurableReceipt> => ({ ...receipt, status: "stored" })),
    claim: vi.fn(async (): Promise<DurableReceipt> => ({ ...receipt, status: "processing", leaseToken: "lease", attempts: 1 })),
    activation: vi.fn(async () => activation), existing: vi.fn(async () => existing), hold,
    fail: vi.fn(async () => {}), commit,
  };
  return { p, store, commit, hold, receipt, activation };
}

describe("durable staged feed", () => {
  it("verifies, reviews and commits a valid full snapshot once", async () => {
    const { p, store, commit, hold } = await fixture();
    const result = await receivePreparedReceipt(p, new Date().toISOString(), store);
    expect(result.status).toBe("imported"); expect(commit).toHaveBeenCalledTimes(1); expect(hold).not.toHaveBeenCalled();
    expect(store.putAndVerify).toHaveBeenCalledWith(expect.anything(), p.bytes);
  });
  it("never commits an already imported delivery", async () => {
    const { p, store, commit, receipt } = await fixture();
    store.reserve = vi.fn(async () => ({ ...receipt, status: "imported" as const }));
    const result = await receivePreparedReceipt(p, new Date().toISOString(), store);
    expect(result.status).toBe("duplicate"); expect(commit).not.toHaveBeenCalled(); expect(store.putAndVerify).not.toHaveBeenCalled();
  });
  it("deduplicates identical bytes under a different delivery id", async () => {
    const { p, store, commit, receipt } = await fixture();
    store.reserve = vi.fn(async () => ({ ...receipt, deliveryId: "original-delivery", status: "imported" as const }));
    expect((await receivePreparedReceipt(p, new Date().toISOString(), store)).status).toBe("duplicate");
    expect(commit).not.toHaveBeenCalled();
  });
  it("holds mixed-dealer rows before inventory writes", async () => {
    const { p, store, commit, hold } = await fixture(csv.replace("HiLineMotors", "OtherDealer"));
    expect((await receivePreparedReceipt(p, new Date().toISOString(), store)).status).toBe("held");
    expect(commit).not.toHaveBeenCalled(); expect(hold).toHaveBeenCalledTimes(1);
  });
  it("holds changed headers until the owner reviews mapping again", async () => {
    const { p, store, commit } = await fixture(csv.replace("Price", "SellingPrice"));
    expect((await receivePreparedReceipt(p, new Date().toISOString(), store)).status).toBe("held");
    expect(commit).not.toHaveBeenCalled();
  });
  it("holds duplicate VINs", async () => {
    const duplicate = csv + csv.split("\n")[1] + "\n";
    const { p, store, commit } = await fixture(duplicate);
    expect((await receivePreparedReceipt(p, new Date().toISOString(), store)).status).toBe("held");
    expect(commit).not.toHaveBeenCalled();
  });
  it("holds stale files", async () => {
    const { p, store, commit } = await fixture();
    expect((await receivePreparedReceipt(p, new Date((now - 40 * 3600) * 1000).toISOString(), store)).status).toBe("held");
    expect(commit).not.toHaveBeenCalled();
  });
  it("counts but never fetches or imports photo URLs", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { p, store, commit } = await fixture();
    await receivePreparedReceipt(p, new Date().toISOString(), store);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(commit.mock.calls[0]![0].review.photoUrls).toBe(1);
    expect(commit.mock.calls[0]![0].rows[0]!.data).not.toHaveProperty("Photos");
    fetchSpy.mockRestore();
  });
  it("does not commit while another worker holds the lease", async () => {
    const { p, store, commit, receipt } = await fixture();
    store.claim = vi.fn(async () => ({ ...receipt, status: "processing" as const, leaseToken: null }));
    expect((await receivePreparedReceipt(p, new Date().toISOString(), store)).status).toBe("processing");
    expect(commit).not.toHaveBeenCalled();
  });
  it("fails closed when private storage verification fails", async () => {
    const { p, store, commit } = await fixture();
    store.putAndVerify = vi.fn(async () => { throw new Error("Stored hash mismatch"); });
    await expect(receivePreparedReceipt(p, new Date().toISOString(), store)).rejects.toThrow("Stored hash mismatch");
    expect(commit).not.toHaveBeenCalled();
  });
  it("does not retry a held validation outcome", async () => {
    const { p, store, commit, receipt } = await fixture(csv.replace("HiLineMotors", "OtherDealer"));
    store.reserve = vi.fn(async () => ({ ...receipt, status: "held" as const }));
    expect((await receivePreparedReceipt(p, new Date().toISOString(), store)).status).toBe("duplicate");
    expect(commit).not.toHaveBeenCalled();
  });
});
