import { describe, expect, it } from "vitest";
import { resolveExecutiveTool, resolveVehicles, factualAd, EXECUTIVE_TOOLS } from "./executive";
const v = { id: "a", year: 2024, make: "Honda", model: "Accord", trim_level: "EX", stock_number: "T100", vin: "DEMO-A", price: 25000, status: "available" };
describe("Executive Assistant safety", () => {
  it("Facebook is a draft, never publication", () => { expect(resolveExecutiveTool("make a Facebook ad for the 2024 Honda Accord")).toBe("marketing"); expect(EXECUTIVE_TOOLS.marketing.mode).toBe("draft"); expect(resolveExecutiveTool("publish Facebook ad")).toBe("unavailable"); });
  it("lead creation requires review", () => { expect(resolveExecutiveTool("add a lead")).toBe("lead"); expect(EXECUTIVE_TOOLS.lead.mode).toBe("review"); });
  it("resolves exact year without choosing another Accord", () => { expect(resolveVehicles("2024 Honda Accord", [v, { ...v, id: "b", year: 2021 }]).map(x => x.id)).toEqual(["a"]); });
  it("keeps ambiguous vehicle choices explicit", () => { expect(resolveVehicles("Honda Accord", [v, { ...v, id: "b" }])).toHaveLength(2); });
  it("never invents a missing price", () => { expect(factualAd({ ...v, price: null })).toContain("Price available on request"); expect(factualAd(v)).toContain("$25,000.00"); });
  it("outbound and finance actions are blocked", () => { expect(resolveExecutiveTool("send SMS to John")).toBe("unavailable"); expect(resolveExecutiveTool("make a credit decision")).toBe("unavailable"); });
  it("recognizes real read tools", () => { expect(resolveExecutiveTool("show customers talking to Dave")).toBe("activity"); expect(resolveExecutiveTool("show today's appointments")).toBe("appointments"); expect(resolveExecutiveTool("summarize pipeline")).toBe("pipeline"); });
});