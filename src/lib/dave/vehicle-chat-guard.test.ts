import { describe, expect, it } from "vitest";
import { guardReply } from "./vehicle-chat-guard";

const facts = { price: 38995, msrp: null, mileage: 41000 };
describe("guardReply", () => {
  it("allows the dealer's public price", () => expect(guardReply("It's listed at $38,995.", facts)).toContain("$38,995"));
  it('normalizes only an exact allowed retail price, never inventing its cents',()=>{expect(guardReply('Listed at $26998.',{price:26998,msrp:null,mileage:84036})).toContain('$26,998');expect(guardReply('Listed at $26,998.50.',{price:26998,msrp:null,mileage:84036})).not.toContain('$26,998.50');});
  it('blocks ungrounded towing and payload claims including Spanish and colon variants',()=>{for(const answer of ['Maximum towing: 12,200 lb','Payload is 2,000 pounds','Capacidad de remolque: 12,200 libras'])expect(guardReply(answer,facts)).not.toMatch(/12,200|2,000/);});
  it("blocks an invented price", () => expect(guardReply("I can do $35,000 today.", facts)).not.toContain("35,000"));
  it("blocks any price when the dealer hid it", () => expect(guardReply("It's $38,995.", { price: null, msrp: null, mileage: null })).not.toContain("38,995"));
  it("blocks rates and monthly payments", () => {
    expect(guardReply("About 6.9% APR.", facts)).not.toContain("6.9");
    expect(guardReply("Roughly $450/mo.", facts)).not.toContain("450");
  });
  it("blocks approval claims", () => expect(guardReply("You're approved!", facts)).not.toMatch(/approved!/));
  it("uses Spanish fallback", () => expect(guardReply("Está aprobado", facts, "es")).toMatch(/equipo/));
  it("keeps ordinary answers", () => expect(guardReply("It has 41,000 miles and all-wheel drive.", facts)).toContain("41,000"));
  it('blocks model-invented staff notifications and delivery outcomes',()=>{expect(guardReply("I've sent your request to the team.",facts)).not.toContain("I've sent");expect(guardReply('Your request is queued.',facts)).not.toContain('is queued');expect(guardReply('The key will be delivered.',facts)).not.toContain('will be delivered');});
  it('blocks invented savings but permits a conditional pricing check',()=>{expect(guardReply("You'll save money on this one.",facts)).not.toContain("You'll save");expect(guardReply('Would you consider another color if the team could offer additional savings? I can check.',facts)).toContain('Would you consider');});
});
