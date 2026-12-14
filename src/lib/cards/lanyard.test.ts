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
  it("fills exactly one Avery sheet with eight different salespeople and their own QR identities", async () => {
    const cards = Array.from({ length: 8 }, (_, i) => dealershipBadge({ ...card, token: `rep-token-${i}`, display_name: `Rep ${i + 1}` }, "Assigned Dealership"));
    const html = await badgeHtml(cards, "avery5390", "/logo.png", { copies: 1, startSlot: 1 });
    expect(html.match(/class="sheet"/g)).toHaveLength(1);
    expect([...html.matchAll(/data-slot="(\d+)"/g)].map(m => m[1])).toEqual(["1", "2", "3", "4", "5", "6", "7", "8"]);
    const codes = [...html.matchAll(/class="qr[^\"]*" src="data:image\/png;base64,([^\"]+)"/g)].map(m => {
      const png = PNG.sync.read(Buffer.from(m[1]!, "base64"));
      return jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data;
    });
    expect(codes).toEqual(cards.map(c => c.qrUrl));
  });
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