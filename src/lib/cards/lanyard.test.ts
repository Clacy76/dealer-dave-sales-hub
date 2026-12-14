import { describe, expect, it } from "vitest";
import { PNG } from "pngjs";
import jsQR from "jsqr";
import { dealershipBadge } from "./lanyard";
import { badgeHtml } from "@/lib/sales/lanyard";

const card = { user_id: "rep-1", token: "permanent-token", display_name: "Ana García", title: "Sales Consultant", phone: "214-555-0100", email: "ana@example.com" };
function decode(html: string) {
  const base64 = html.match(/class="qr[^"]*" src="data:image\/png;base64,([^"]+)"/)?.[1];
  expect(base64).toBeTruthy();
  const png = PNG.sync.read(Buffer.from(base64!, "base64"));
  return jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data;
}

describe("dealership lanyards", () => {
  it("keeps each dealership salesperson's permanent card QR, not an internal Sales QR", async () => {
    const html = await badgeHtml([dealershipBadge(card, "First Dealership")], "badge4x3", "/logo.png");
    expect(decode(html)).toBe("https://newlook.dealeriq.co/card/permanent-token");
    const other = await badgeHtml([dealershipBadge({ ...card, token: "other-dealer-token" }, "Second Dealership")], "avery5390", "/logo.png");
    expect(decode(other)).toBe("https://newlook.dealeriq.co/card/other-dealer-token");
  });
  it("retains the internal Sales destination when no dealership adapter is supplied", async () => {
    expect(decode(await badgeHtml([card], "badge4x3", "/logo.png"))).toBe("https://newlook.dealeriq.co/meet/permanent-token");
  });
  it("only adapts printable fields and leaves source card identity unchanged", () => {
    const original = { ...card, active: false };
    const badge = dealershipBadge(original, "Test Dealership", "https://example.com/photo.jpg");
    expect(original).toEqual({ ...card, active: false });
    expect(badge).toMatchObject({ token: card.token, display_name: card.display_name, phone: card.phone, email: card.email, dealershipName: "Test Dealership", photo: "https://example.com/photo.jpg" });
  });
});