import { describe, it, expect } from "vitest";
import { clickToConfirmUrl } from "./confirm-link";
const verify = (type: string, redirect: string) => `https://auth.example.test/auth/v1/verify?token=pkce_abc123&type=${type}&redirect_to=${encodeURIComponent(redirect)}`;
describe("sign-up links survive email scanners", () => {
  it("routes the email button to the app's click-to-confirm page, keeping the destination", () => {
    const u = new URL(clickToConfirmUrl(verify("signup", "https://newlook.dealeriq.co/auth?next=%2Finvite%2Fabc"), "https://fallback.test"));
    expect(u.origin + u.pathname).toBe("https://newlook.dealeriq.co/auth/confirm");
    expect(u.searchParams.get("token_hash")).toBe("pkce_abc123");
    expect(u.searchParams.get("type")).toBe("signup");
    expect(u.searchParams.get("next")).toBe("/invite/abc");
  });
  it("never redirects to another site after confirming", () => {
    expect(new URL(clickToConfirmUrl(verify("magiclink", "https://newlook.dealeriq.co/auth?next=%2F%2Fevil.test"), "https://x.test")).searchParams.get("next")).toBe("/app");
  });
  it("leaves unrecognised links unchanged", () => {
    expect(clickToConfirmUrl("https://auth.example.test/other", "https://x.test")).toBe("https://auth.example.test/other");
  });
  it("keeps the reset-password path so recovery opens the new-password form", () => {
    const u = new URL(clickToConfirmUrl(verify("recovery", "https://newlook.dealeriq.co/reset-password?next=%2Fsales"), "https://fallback.test"));
    expect(u.searchParams.get("type")).toBe("recovery");
    expect(u.searchParams.get("next")).toBe("/reset-password?next=%2Fsales");
  });
});
