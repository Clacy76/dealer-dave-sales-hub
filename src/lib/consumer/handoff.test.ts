import { describe, it, expect } from "vitest";
import { parseVisits, detectPlatform, saveRecentVisit, readRecentVisits, forgetRecentVisits } from "./handoff";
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
  it('retains showroom/vehicle context but discards identity and chat credentials',()=>{
    const rows=parseVisits(JSON.stringify([{token:'8024f169ea109987e14907f0eb65a5a2',dealer:'Hi Line Motors',vehicle:'Showroom',at:1,kind:'sign',selected:'478afec8180147ba',source:'website',email:'private@example.test',secret:'a'.repeat(64)},{token:'b'.repeat(64),dealer:'x',vehicle:'y',at:2}]));
    expect(rows).toEqual([{token:'8024f169ea109987e14907f0eb65a5a2',dealer:'Hi Line Motors',vehicle:'Showroom',at:1,kind:'sign',selected:'478afec8180147ba',source:'website'}]);
  });
  it('persists the exact website and selected-car context through the install handoff',()=>{
    forgetRecentVisits();saveRecentVisit({token:'8024f169ea109987e14907f0eb65a5a2',dealer:'Hi Line Motors',vehicle:'Showroom',kind:'sign',selected:'478afec8180147ba',source:'website'});
    expect(readRecentVisits()[0]).toMatchObject({kind:'sign',selected:'478afec8180147ba',source:'website'});forgetRecentVisits();
  });
});
