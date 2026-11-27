import { describe, it, expect } from "vitest";
import { buildVCard, salesCardUrl, publicSalesPrompt, LANYARD_SIZES , salesLiveOpening, demoVehicleContext, campaignContext, BLACK_FRIDAY_OFFER, blackFridayActive } from "./card";

describe("sales digital card", () => {
  it("printed QR always targets the production host", () => {
    expect(salesCardUrl("abc12345")).toBe("https://newlook.dealeriq.co/meet/abc12345");
  });
  it("vCard contains only public fields and DealerIQ org", () => {
    const v = buildVCard({ display_name: "Curtis Lacy", title: "Founder", phone: "(214) 555-0100", email: "c@dealeriq.co" }, "https://newlook.dealeriq.co/meet/x");
    expect(v).toContain("N:Lacy;Curtis;;;");
    expect(v).toContain("ORG:DealerIQ");
    expect(v).toContain("TEL;TYPE=WORK,VOICE:(214) 555-0100");
    expect(v.startsWith("BEGIN:VCARD")).toBe(true);
  });
  it("omits missing phone/email instead of inventing them", () => {
    const v = buildVCard({ display_name: "Pat", title: null, phone: null, email: null }, "u");
    expect(v).not.toContain("TEL");
    expect(v).not.toContain("EMAIL");
  });
  it("public assistant is about DealerIQ, not vehicle shopping, and spells D.A.I.V.E.", () => {
    const p = publicSalesPrompt({ display_name: "Curtis", title: null }, "es");
    expect(p).toContain("D.A.I.V.E.");
    expect(p).toContain("not a car shopping assistant");
    expect(p).toContain("Reply in Spanish");
  });
  it("offers the 3x4 lanyard badge size", () => {
    expect(LANYARD_SIZES.map((s) => s.id)).toContain("badge4x3");
  });
});

import { cardInitials, cardPhotoProblem, fitWithin } from "./card";
import { badgeHtml } from "./lanyard";
describe("card photo helpers", () => {
  it("initials fallback", () => { expect(cardInitials("curtis lacy")).toBe("CL"); expect(cardInitials("Ana María de la Cruz")).toBe("AC"); expect(cardInitials("  ")).toBe("?"); });
  it("accepts phone photos, rejects non-images and huge files", () => {
    expect(cardPhotoProblem({ type: "image/heic", size: 4e6 })).toBeNull();
    expect(cardPhotoProblem({ type: "application/pdf", size: 1 })).not.toBeNull();
    expect(cardPhotoProblem({ type: "image/jpeg", size: 16 * 1024 * 1024 })).not.toBeNull();
  });
  it("resizes down only", () => { expect(fitWithin(4000, 4000, 640)).toEqual({ w: 640, h: 640 }); expect(fitWithin(300, 300, 640)).toEqual({ w: 300, h: 300 }); });
  it("badge shows photo on large size only, escaped", async () => {
    const c = { token: "abcd1234", display_name: "A B", title: null, phone: null, email: null, photo: 'https://x/p.jpg?a="1"' };
    expect(await badgeHtml([c], "badge4x3", "/l.png")).toContain('class="photo" src="https://x/p.jpg?a=&quot;1&quot;"');
    expect(await badgeHtml([{ ...c, photo: null }], "badge4x3", "/l.png")).not.toContain('class="photo"');
  });
});
describe("website link", () => {
  it("vCard includes dealeriq.co and the card link", () => {
    const v = buildVCard({ display_name: "A B", title: null, phone: null, email: null }, "https://newlook.dealeriq.co/meet/abcd1234");
    expect(v).toContain("URL;TYPE=WORK:https://dealeriq.co\r\n"); expect(v).toContain("URL:https://newlook.dealeriq.co/meet/abcd1234");
  });
  it("both badge sizes show dealeriq.co", async () => {
    const c = { token: "abcd1234", display_name: "A B", title: null, phone: null, email: null };
    for (const s of ["badge4x3", "cr80"] as const) expect(await badgeHtml([c], s, "/l.png")).toContain("<footer>dealeriq.co</footer>");
  });
});
describe("card voice + VIN demo", () => {
  it("opening says the exact greeting and Dave pronunciation", () => {
    expect(salesLiveOpening("en")).toContain("Welcome to DealerIQ. I'm D.A.I.V.E. How can I help you?");
    expect(salesLiveOpening("en")).toContain("as the name Dave");
    expect(salesLiveOpening("es")).toContain("Bienvenido a DealerIQ. Soy D.A.I.V.E.");
  });
  it("demo context lists only decoded facts and states unknowns", () => {
    const c = demoVehicleContext({ vin: "3GCUYEED9KG199745", year: "2019", make: "Chevrolet", model: "Silverado 1500", trim: "RST", body: "Pickup", engine: "" });
    expect(c).toContain("Year: 2019"); expect(c).not.toContain("Engine:");
    expect(c).toMatch(/do NOT know.*options.*price.*towing/);
    expect(demoVehicleContext(null)).toBe("");
  });
});
describe("Black Friday card offer", () => {
  it("is $999/month, regular $1,499/month, sign-up fee $0", () => {
    expect(BLACK_FRIDAY_OFFER).toMatchObject({ regularMonthly: 1499, monthly: 999, signupFee: 0, code: "DLR-BLK", discountMonths: 6 });
    const c = campaignContext("black-friday", new Date("2026-11-28T12:00:00Z"));
    expect(c).toContain("$999 per month for the first 6 monthly bills"); expect(c).toContain("regular $1,499 per month"); expect(c).toContain("waived ($0)");
    expect(c).not.toMatch(/\$9\.99|\$14\.99/);
  });
  it("ends Nov 30 2026 11:59:59 PM Chicago", () => {
    expect(blackFridayActive(new Date("2026-12-01T05:59:59Z"))).toBe(true);
    expect(blackFridayActive(new Date("2026-12-01T06:00:00Z"))).toBe(false);
    expect(campaignContext("black-friday", new Date("2026-12-01T06:00:00Z"))).toBe("");
  });
  it("is absent outside the campaign page", () => { expect(campaignContext(null)).toBe(""); });
});
