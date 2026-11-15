import { describe, it, expect, vi } from "vitest";
import { photoJobSchema, selectPhotoPhase, PHOTO_BYTE_INGESTION_ENABLED, PHOTO_MAX_ATTEMPTS, jpegDimensions, photoReceiptSchema } from "./photo-ingestion";
import { handlePhotoIntake, persistSanitizedPhoto, type PhotoIntakePorts } from "./photo-ingestion.server";
import { HILINE_PHOTO_DEALERSHIP } from "./photo-csv";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const items = Array.from({ length: 233 }, (_, n) => ({ vehicleId: id(n + 1), sourceHash: n.toString(16).padStart(64, "0"), ordinal: 0 }));
const receipt = { jobId: id(1), itemId: id(2), leaseToken: id(3), contentHash: "a".repeat(64), width: 32, height: 32, bytes: 10, sanitizer: "pillow-rgb-jpeg-v1" as const };
const ports = (): PhotoIntakePorts => ({ claim: vi.fn(), prepare: vi.fn().mockResolvedValue({ path: "private/path", committed: false }), put: vi.fn().mockResolvedValue(undefined), commit: vi.fn().mockResolvedValue({}), fail: vi.fn().mockResolvedValue(undefined) });
describe("HiLine private intake", () => {
  it("accepts current 237 covers and all 12735 gallery items beyond the stale 12556 limit", () => {
    const covers = Array.from({ length: 237 }, (_, n) => ({ vehicleId: id(n + 1), sourceHash: n.toString(16).padStart(64, "0"), ordinal: 0 }));
    const gallery = covers.flatMap((c, n) => Array.from({ length: n === 0 ? 36 : n === 1 ? 87 : n < 159 ? 54 : 53 }, (_, ordinal) => ({ ...c, ordinal, sourceHash: (n * 100 + ordinal).toString(16).padStart(64, "0") })));
    const base = { dealershipId: HILINE_PHOTO_DEALERSHIP, providerDealerId: "HiLineMotors", host: "images.dealersync.com", csvHash: "a".repeat(64), authorizationId: id(1) };
    expect(selectPhotoPhase(covers, "covers")).toMatchObject({ selected: 237, expected: 237, ready: true });
    expect(photoJobSchema.safeParse({ ...base, phase: "covers", confirmation: "APPROVE CURRENT FEED COVERS", items: covers }).success).toBe(true);
    expect(gallery).toHaveLength(12735);
    expect(photoJobSchema.safeParse({ ...base, phase: "galleries", confirmation: "APPROVE FULL GALLERIES", items: gallery }).success).toBe(true);
    expect(selectPhotoPhase(gallery, "galleries").expected).toBe(12735);
  });
  it("selects exactly three distinct first covers, not first three gallery URLs", () => {
    const selection = selectPhotoPhase(items.flatMap(i => [i, { ...i, ordinal: 1, sourceHash: "f".repeat(64) }]), "canary");
    expect(selection.selected).toBe(3); expect(selection.items.map(i => i.vehicleId)).toEqual([id(1), id(2), id(3)]);
  });
  it("uses current cover counts rather than the historical 233", () => { expect(selectPhotoPhase(items.slice(1), "covers")).toMatchObject({ selected: 232, expected: 232, ready: true }); expect(selectPhotoPhase([], "covers").ready).toBe(false); });
  it("uses actual gallery counts rather than the historical 12556", () => { expect(selectPhotoPhase(items, "galleries")).toMatchObject({ expected: 233, ready: true }); });
  it("rejects duplicate covers", () => { const item = { vehicleId: id(1), sourceHash: "a".repeat(64), ordinal: 0 }; expect(() => selectPhotoPhase([item, item], "canary")).toThrow(); });
  it("limits retries to three and concurrency to one", () => { expect(PHOTO_MAX_ATTEMPTS).toBe(3); expect(selectPhotoPhase(items, "canary").concurrency).toBe(1); });
  it("requires exact dealer, phase size and explicit approval", () => {
    const job = { dealershipId: HILINE_PHOTO_DEALERSHIP, providerDealerId: "HiLineMotors", host: "images.dealersync.com", phase: "canary", csvHash: "a".repeat(64), authorizationId: id(1), confirmation: "APPROVE 3 COVER TEST", items: items.slice(0, 3) };
    expect(photoJobSchema.safeParse(job).success).toBe(true);
    for (const override of [{ dealershipId: id(99) }, { confirmation: "APPROVE 233 COVERS" }, { items: items.slice(0, 2) }, { host: "other.test" }]) expect(photoJobSchema.safeParse({ ...job, ...override }).success).toBe(false);
  });
  it("does not accept source URLs at byte intake", () => { expect(photoReceiptSchema.safeParse({ ...receipt, sourceUrl: "https://images.dealersync.com/not-fetched" }).success).toBe(false); });
  it("bounds pixels and bytes", () => { expect(photoReceiptSchema.safeParse({ ...receipt, width: 12000, height: 12000 }).success).toBe(false); expect(photoReceiptSchema.safeParse({ ...receipt, bytes: 10485761 }).success).toBe(false); });
  it("rejects malformed JPEG and embedded metadata", () => { expect(() => jpegDimensions(new Uint8Array([255,216,255,225,0,2,255,217]))).toThrow(); expect(() => jpegDimensions(new Uint8Array([1,2]))).toThrow(); });
  it("uploads bytes then commits private metadata", async () => { const p = ports(); expect(await persistSanitizedPhoto(p, receipt, new Uint8Array([1]), id(4))).toEqual({ state: "committed_private" }); expect(p.put).toHaveBeenCalledOnce(); expect(p.commit).toHaveBeenCalledOnce(); });
  it("idempotent committed receipt never uploads again", async () => { const p = ports(); vi.mocked(p.prepare).mockResolvedValue({ path: "private/path", committed: true }); expect(await persistSanitizedPhoto(p, receipt, new Uint8Array([1]), id(4))).toEqual({ state: "already_committed" }); expect(p.put).not.toHaveBeenCalled(); });
  it("failed upload cannot claim completion", async () => { const p = ports(); vi.mocked(p.put).mockRejectedValue(new Error("storage")); await expect(persistSanitizedPhoto(p, receipt, new Uint8Array([1]), id(4))).rejects.toThrow("unconfirmed"); expect(p.commit).not.toHaveBeenCalled(); expect(p.fail).toHaveBeenCalledOnce(); });
  it("ambiguous commit retains durable bytes and records retry", async () => { const p = ports(); vi.mocked(p.commit).mockRejectedValue(new Error("timeout")); await expect(persistSanitizedPhoto(p, receipt, new Uint8Array([1]), id(4))).rejects.toThrow(); expect(p.fail).toHaveBeenCalledOnce(); });
  it("both real endpoints are locked before body reading", async () => {
    expect(PHOTO_BYTE_INGESTION_ENABLED).toBe(false);
    for (const kind of ["jobs", "bytes", "source"] as const) {
      const request = new Request("http://localhost/intake", { method: "POST", body: "not parsed" });
      expect((await handlePhotoIntake(request, kind)).status).toBe(503); expect(request.bodyUsed).toBe(false);
    }
  });
});