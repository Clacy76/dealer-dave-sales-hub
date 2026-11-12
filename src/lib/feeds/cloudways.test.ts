import { describe, expect, it } from "vitest";
import { cloudwaysShadowReadiness } from "./cloudways";
const stat = { size: 100, modifiedNs: "1800000000000000000", identity: "1:42" };
const evidence = { fileName: "dealersync-dealeriq.csv", providerDealerId: "HiLineMotors", bytes: 100, sha256: "a".repeat(64), before: stat, after: stat, regularFile: true, symlink: false, completedDeliveryVerified: true };
describe("Cloudways read-only shadow evidence", () => {
  it("binds the exact legacy file and HiLine rooftop", () => {
    expect(cloudwaysShadowReadiness(evidence).shadowCandidate).toBe(true);
    expect(() => cloudwaysShadowReadiness({ ...evidence, fileName: "other.csv" })).toThrow();
    expect(() => cloudwaysShadowReadiness({ ...evidence, providerDealerId: "OtherDealer" })).toThrow();
  });
  it("never authorizes a live import even with completed stable delivery", () => { const r = cloudwaysShadowReadiness(evidence); expect(r.liveImportAuthorized).toBe(false); expect(r.inventoryWritten).toBe(false); });
  it("rejects changing or partially received files", () => { expect(cloudwaysShadowReadiness({ ...evidence, after: { ...stat, modifiedNs: "1800000000000000001" } }).shadowCandidate).toBe(false); expect(cloudwaysShadowReadiness({ ...evidence, bytes: 99 }).stableRead).toBe(false); });
  it("does not infer completed delivery from stable file stats", () => { const r = cloudwaysShadowReadiness({ ...evidence, completedDeliveryVerified: false }); expect(r.stableRead).toBe(true); expect(r.shadowCandidate).toBe(false); });
  it("rejects symlinks and empty exports", () => { expect(cloudwaysShadowReadiness({ ...evidence, symlink: true }).shadowCandidate).toBe(false); expect(() => cloudwaysShadowReadiness({ ...evidence, bytes: 0 })).toThrow(); });
});