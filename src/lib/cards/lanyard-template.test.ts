import { describe, expect, it } from "vitest";
import { PNG } from "pngjs";
import jsQR from "jsqr";
import { CLAY_LANYARD_DEALER, lanyardTemplateFor, lanyardTemplateFields } from "./lanyard-template";
import { dealershipBadge } from "./lanyard";
import { badgeHtml } from "@/lib/sales/lanyard";
const card = { user_id: "rep", token: "abc12345", display_name: "Cornelius Love", title: "Sales", phone: null, email: null };
describe("reference dealership lanyard", () => {
  it("defaults only the assigned Volkswagen dealership to the reference template", () => {
    expect(lanyardTemplateFor(CLAY_LANYARD_DEALER)).toBe("clay-volkswagen");
    expect(lanyardTemplateFor("other-dealer")).toBe("classic");
    expect(lanyardTemplateFields("clay-volkswagen", "other-dealer")).toEqual({});
    expect(lanyardTemplateFields("classic", CLAY_LANYARD_DEALER)).toEqual({});
  });
  it("preserves eight distinct permanent card destinations in the reference sheet", async () => {
    const badges = Array.from({ length: 8 }, (_, i) => ({ ...dealershipBadge({ ...card, token: `token${i}abc` }, "Original dealership name"), ...lanyardTemplateFields("clay-volkswagen", CLAY_LANYARD_DEALER) }));
    const html = await badgeHtml(badges, "avery5390", "/logo");
    const decoded = [...html.matchAll(/class="qr" src="data:image\/png;base64,([^"]+)"/g)].map(m => {
      const png = PNG.sync.read(Buffer.from(m[1]!, "base64"));
      return jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data;
    });
    expect(decoded).toEqual(badges.map(c => c.qrUrl));
    expect(html.match(/class="sheet"/g)).toHaveLength(1);
  });
});
