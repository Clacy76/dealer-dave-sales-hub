import { describe, it, expect } from "vitest";
import { parseVisits, detectPlatform } from "./handoff";
describe("take-dave handoff", () => {
  it("drops entries that carry a malformed token (e.g. a URL or secret blob)", () => {
    const raw = JSON.stringify([{ token: "abc123XYZ", dealer: "HiLine", vehicle: "2022 Ford", at: 1 }, { token: "https://x/y?secret=1", dealer: "x", vehicle: "y", at: 2 }]);
    expect(parseVisits(raw).map((v) => v.token)).toEqual(["abc123XYZ"]);
  });
  it("detects iPadOS desktop UA as iOS", () => {
    expect(detectPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X)", 5)).toBe("ios");
    expect(detectPlatform("Mozilla/5.0 (Linux; Android 14)", 5)).toBe("android");
    expect(detectPlatform("Mozilla/5.0 (Windows NT 10.0)", 0)).toBe("desktop");
  });
});
