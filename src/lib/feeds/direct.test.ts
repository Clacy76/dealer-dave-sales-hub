import { describe, expect, it } from "vitest";
import { directSetupSchema, reviewDirectSnapshot } from "./direct";
import { prepareDirectReceipt } from "./direct-stage.server";
import { webhookSignature } from "./security";

const now = 1_800_000_000;
const source = { id: "11111111-2222-4333-8444-555555555555", dealershipId: "18e41ad9-fe06-407b-9533-d02c7c1830b9", activeCredential: true };
const setup = directSetupSchema.parse({ dealershipId: source.dealershipId, provider: "DealerSync", providerDealerId: "HiLineMotors", fullSnapshotConfirmed: true, consent: true });
const csv = "DealerID,VIN,Stock,Year,Make,Model\r\nHiLineMotors,1HGCM82633A004352,A1,2003,Honda,Accord\r\n";
const existing = [{ vin: "1HGCM82633A004352", stock_number: "A1", price: null, status: "available" }];
const review = (text: string) => reviewDirectSnapshot(text, setup, existing, new Date(now * 1000).toISOString(), now * 1000);
async function request(body = csv, secret = "fixture-only", delivery = "daily-0001") {
  return new Request("https://receiver.example/api/public/feeds/" + source.id, { method: "POST", body, headers: {
    "content-type": "text/csv; charset=utf-8", "x-dealeriq-timestamp": String(now), "x-dealeriq-delivery": delivery,
    "x-dealeriq-signature": await webhookSignature(secret, String(now), body),
  } });
}
describe("direct delivery preparation", () => {
  it("accepts dealer setup with no manually created Drive folder", () => { expect(setup.providerDealerId).toBe("HiLineMotors"); expect("folderId" in setup).toBe(false); });
  it("requires affirmative rooftop authorization", () => { expect(directSetupSchema.safeParse({ ...setup, consent: false }).success).toBe(false); });
  it("validates exact HiLine rows without inventory changes", () => { const r = review(csv); expect(r.snapshotValidated).toBe(true); expect(r.inventoryWritten).toBe(false); expect(r.missingAction).toBe("review_only"); });
  it("holds mixed rooftop uploads in their entirety", () => { expect(review(csv + "OtherDealer,2HGCM82633A004353,A2,2003,Honda,Accord").snapshotValidated).toBe(false); });
  it("holds blank full snapshots instead of deleting inventory", () => { expect(() => review("")).toThrow(); expect(existing).toHaveLength(1); });
  it("holds duplicate VINs", () => { expect(review(csv + "HiLineMotors,1HGCM82633A004352,A2,2003,Honda,Accord").snapshotValidated).toBe(false); });
  it("places raw CSV in a dealer/source/delivery-specific proposed private path", async () => {
    const staged = await prepareDirectReceipt(await request(), source, "fixture-only", now);
    expect(staged.receipt.objectPath).toBe(`${source.dealershipId}/${source.id}/daily-0001/${staged.receipt.contentSha256}.csv`);
    expect(staged.bytes).toEqual(new TextEncoder().encode(csv)); expect(staged.receipt.bytes).toBe(new TextEncoder().encode(csv).byteLength);
  });
  it("preserves BOM and line endings in staged bytes", async () => { const raw = "\ufeff" + csv; expect((await prepareDirectReceipt(await request(raw), source, "fixture-only", now)).bytes).toEqual(new TextEncoder().encode(raw)); });
  it("rejects the wrong per-source signing credential", async () => { await expect(prepareDirectReceipt(await request(), source, "different-fixture", now)).rejects.toThrow("Invalid signature"); });
  it("rejects revoked credentials before reading bytes", async () => { await expect(prepareDirectReceipt(await request(), { ...source, activeCredential: false }, "fixture-only", now)).rejects.toThrow("revoked"); });
  it("rejects expired signed uploads", async () => { await expect(prepareDirectReceipt(await request(), source, "fixture-only", now + 301)).rejects.toThrow("expired"); });
  it("rejects malformed source identity", async () => { await expect(prepareDirectReceipt(await request(), { ...source, id: "HiLineMotors" }, "fixture-only", now)).rejects.toThrow(); });
  it("rejects multipart uploads", async () => { const r = await request(); r.headers.set("content-type", "multipart/form-data"); await expect(prepareDirectReceipt(r, source, "fixture-only", now)).rejects.toThrow("text/csv"); });
  it("gives matching proposed receipts on repeat bytes without claiming durable acceptance", async () => {
    const a = await prepareDirectReceipt(await request(), source, "fixture-only", now);
    const b = await prepareDirectReceipt(await request(), source, "fixture-only", now);
    expect(a.receipt).toEqual(b.receipt);
    const changed = await prepareDirectReceipt(await request(csv.replace("Accord", "Civic")), source, "fixture-only", now);
    expect(changed.receipt.contentSha256).not.toBe(a.receipt.contentSha256);
  });
});