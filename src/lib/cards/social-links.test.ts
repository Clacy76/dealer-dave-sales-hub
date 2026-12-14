import { describe, expect, it } from "vitest";
import { normalizeSocialLink, savedSocialLinks } from "./social-links";
describe("social profile links", () => {
  it.each(["facebook", "instagram", "linkedin"] as const)("accepts a public %s HTTPS link and strips tracking", platform => {
    expect(normalizeSocialLink(platform, `https://www.${platform}.com/my-profile?tracking=1#top`)).toBe(`https://www.${platform}.com/my-profile`);
    expect(normalizeSocialLink(platform, " ")).toBe("");
  });
  it.each(["http://facebook.com/me", "https://facebook.com.evil.test/me", "https://evil.test/facebook.com/me", "https://user:password@facebook.com/me", "https://facebook.com:444/me", "javascript:alert(1)", "https://facebook.com/dialog/oauth", "https://facebook.com/"])("rejects unsafe link %s", url => {
    expect(() => normalizeSocialLink("facebook", url)).toThrow();
  });
  it("never renders unsafe saved URLs or treats links as credentials", () => {
    expect(savedSocialLinks({ socialLinks: { facebook: "javascript:alert(1)", instagram: "https://instagram.com/myself", linkedin: "https://linkedin.com/in/myself" } })).toEqual({ facebook: "", instagram: "https://instagram.com/myself", linkedin: "https://linkedin.com/in/myself" });
  });
});