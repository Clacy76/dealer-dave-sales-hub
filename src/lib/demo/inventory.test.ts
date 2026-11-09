import { describe, it, expect } from "vitest";
import { demoVehicles, demoKey, demoQrUrl, canManageDemo, startJourney, consentedDemoLead, demoHandoff, demoAppointment, demoAnswer } from "./inventory";
describe("isolated demo inventory", () => {
  it("provides 12 fixtures with conspicuous invalid identifiers", () => {
    const rows=demoVehicles();expect(rows).toHaveLength(12);
    for(const v of rows) {expect(v.vin).toContain("DEMO-NOT-A-VIN");expect(v.stock).toMatch(/^DEMO-/);}
  });
  it("owner only controls",()=>{expect(canManageDemo(["owner"])).toBe(true);for(const role of ["sales_manager","consultant","inventory_staff","platform_admin"])expect(canManageDemo([role])).toBe(false);});
  it("separates user and tenant state",()=>{expect(demoKey("a","x")).not.toBe(demoKey("b","x"));expect(demoKey("a","x")).not.toBe(demoKey("a","y"));});
  it("QR can never target production",()=>{expect(new URL(demoQrUrl("demo-1")).hostname).toBe("demo.invalid");});
  it("scan never creates a lead; affirmative consent required",()=>{const j=startJourney("demo-1");expect(j.lead).toBe(false);expect(()=>consentedDemoLead(j)).toThrow();expect(consentedDemoLead({...j,consent:true}).lead).toBe(true);});
  it("handoff and appointment require a consented lead",()=>{const j=startJourney("demo-2");expect(()=>demoHandoff(j)).toThrow();expect(()=>demoAppointment(j)).toThrow();const lead=consentedDemoLead({...j,consent:true});expect(demoHandoff(lead).handoff).toBe("requested");expect(demoHandoff(lead,true).handoff).toBe("claimed");expect(demoAppointment(lead).appointment).toBe(true);});
  it("Honda has no unverified image and replacement concept is separate",()=>{const rows=demoVehicles();expect(rows[0]?.image).toBeNull();expect(rows[11]?.make).toBe("DealerIQ");expect(rows[11]?.image).toBe("concept");});
  it("Dave uses exact sample facts and refuses finance",()=>{const v=demoVehicles()[0];if(!v)throw new Error("Missing Honda fixture");expect(demoAnswer(v,"price")).toContain("24,950");expect(demoAnswer(v,"stock")).toContain("DEMO-001");expect(demoAnswer(v,"credit approval")).toContain("unavailable");});
});