import { describe, it, expect } from "vitest";
import { inviteLink } from "./invite-link";
describe("inviteLink", () => {
  it("uses the live site from the editor preview", () => {
    expect(inviteLink("abc", "id-preview--x.lovable.app", "https://id-preview--x.lovable.app")).toBe("https://newlook.dealeriq.co/invite/abc");
  });
  it("keeps the current live origin", () => {
    expect(inviteLink("abc", "newlook.dealeriq.co", "https://newlook.dealeriq.co")).toBe("https://newlook.dealeriq.co/invite/abc");
  });
});
