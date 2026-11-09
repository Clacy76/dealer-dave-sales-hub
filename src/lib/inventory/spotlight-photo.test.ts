import { describe, expect, it } from "vitest";
import { spotlightPhotoCandidates, photoRecovery } from "./spotlight-photo";
const photo = { storage_path: "dealer/vehicle/a.jpg", approved: true, caption: null, position: 0 };
describe("exact spotlight photographs", () => {
  it("never treats Honda test swatches as real inventory photos", () => {
    expect(spotlightPhotoCandidates([photo], "dealer", "vehicle", true)).toEqual([]);
  });
  it("requires the exact dealer and vehicle storage path", () => {
    expect(spotlightPhotoCandidates([photo], "other", "vehicle")).toEqual([]);
    expect(spotlightPhotoCandidates([photo], "dealer", "other")).toEqual([]);
    expect(spotlightPhotoCandidates([photo], "dealer", "vehicle")).toEqual([photo]);
  });
  it("missing and unapproved photos stay unavailable", () => {
    expect(spotlightPhotoCandidates([], "dealer", "vehicle")).toEqual([]);
    expect(spotlightPhotoCandidates([{...photo, approved:false}], "dealer", "vehicle")).toEqual([]);
  });
  it("rejects illustrative samples even if approved incorrectly", () => {
    expect(spotlightPhotoCandidates([{...photo, caption:"SYNTHETIC SAMPLE coupe"}], "dealer", "vehicle")).toEqual([]);
  });
  it("refreshes an expired URL once and bounds broken-image retries", () => {
    expect(photoRecovery(0)).toBe("refresh");
    expect(photoRecovery(1)).toBe("unavailable");
    expect(photoRecovery(10)).toBe("unavailable");
  });
});