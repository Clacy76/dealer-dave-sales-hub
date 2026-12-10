import { describe, expect, it } from "vitest";
import { dealerSyncBridgeVisible, feedsForDealership, providerVisible, visibleProviders } from "./provider-visibility";

const hiline = "18e41ad9-fe06-407b-9533-d02c7c1830b9";
describe("dealer-specific provider visibility", () => {
  it("returns only feeds belonging to the selected dealership for multi-dealership readers", () => {
    const sources = [{ dealership_id: hiline, provider: "custom", name: "DealerSync" }, { dealership_id: "richardson", provider: "vauto", name: "vAuto" }];
    expect(feedsForDealership("richardson", sources)).toEqual([sources[1]]);
  });
  it("does not show the HiLine bridge in a different dealership without its own matching source", () => {
    expect(dealerSyncBridgeVisible("richardson", [{ dealership_id: hiline, provider: "custom", name: "DealerSync" }])).toBe(false);
  });
  it("preserves the bridge for HiLine and another dealership's own configured DealerSync source", () => {
    expect(dealerSyncBridgeVisible(hiline, [])).toBe(true);
    expect(dealerSyncBridgeVisible("other-dealer", [{ dealership_id: "other-dealer", provider: "custom", name: "DealerSync inventory" }])).toBe(true);
  });
  it("limits the exact HiLine dealership ID to the DealerSync adapter", () => {
    expect(visibleProviders(hiline).map(p => p.id)).toEqual(["custom"]);
    expect(providerVisible(hiline, "custom")).toBe(true);
  });
  it("excludes vAuto from HiLine", () => {
    expect(providerVisible(hiline, "vauto")).toBe(false);
  });
  it("excludes other irrelevant providers from HiLine", () => {
    expect(providerVisible(hiline, "cdk")).toBe(false);
    expect(providerVisible(hiline, "tekion")).toBe(false);
  });
  it("preserves vAuto preparation for Sherman", () => {
    expect(providerVisible("4c8a6404-3f68-4a3e-a0c7-34c61903c781", "vauto")).toBe(true);
  });
  it("preserves the provider catalog for future rooftops without granting feed authorization", () => {
    expect(visibleProviders("future-approved-rooftop").map(p => p.id)).toEqual(["vauto", "cdk", "tekion", "custom"]);
    expect(providerVisible("future-approved-rooftop", "unknown")).toBe(false);
  });
});