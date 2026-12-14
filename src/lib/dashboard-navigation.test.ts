import { describe, expect, it } from "vitest";
import { dashboardPath, safeDashboardNext } from "./dashboard-navigation";
describe("direct dashboard navigation", () => {
  it("salesperson lands directly on Leads", () => expect(dashboardPath([{ dealership_id: "a", role: "consultant" }])).toBe("/c/a/leads"));
  it.each(["sales_manager", "general_manager", "general_sales_manager"] as const)("%s lands directly on the full dealership management dashboard", role => {
    expect(dashboardPath([{ dealership_id: "a", role }])).toBe("/d/a");
    expect(dashboardPath([{ dealership_id: "a", role: "consultant" as const }, { dealership_id: "a", role }])).toBe("/d/a");
  });
  it("inventory manager lands directly in sticker operations", () => expect(dashboardPath([{ dealership_id: "a", role: "inventory_staff" }])).toBe("/d/a/inventory-manager"));
  it("owner with platform administration still lands at their dealership", () => expect(dashboardPath([{ dealership_id: "a", role: "owner" }], null, true)).toBe("/d/a"));
  it("remembers an authorized dealership but rejects stale membership", () => { const m = [{ dealership_id: "a", role: "consultant" as const }, { dealership_id: "b", role: "owner" as const }]; expect(dashboardPath(m, "b")).toBe("/d/b"); expect(dashboardPath(m, "unauthorized")).toBe("/c/a/leads"); });
  it("switches using only destination roles, preserving authorized management and dual roles", () => {
    const m = [{ dealership_id: "hiline", role: "owner" as const }, { dealership_id: "richardson", role: "consultant" as const }, { dealership_id: "richardson", role: "sales_manager" as const }];
    expect(dashboardPath(m, "richardson")).toBe("/d/richardson");
    expect(dashboardPath(m.filter(row => row.role !== "sales_manager"), "richardson")).toBe("/c/richardson/leads");
  });
  it("preserves lead deep links", () => expect(safeDashboardNext("/d/a/leads/b?tab=notes")).toBe("/d/a/leads/b?tab=notes"));
  it("default aliases and unsafe targets cannot loop or redirect externally", () => { for (const n of ["/auth", "/app", "/dashboard", "//evil.test", "/\\evil.test"]) expect(safeDashboardNext(n)).toBeNull(); });
});