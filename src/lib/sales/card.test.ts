import { describe, it, expect } from "vitest";
import { buildVCard, salesCardUrl, publicSalesPrompt, LANYARD_SIZES } from "./card";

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
