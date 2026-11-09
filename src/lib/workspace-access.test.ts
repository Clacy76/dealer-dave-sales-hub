import { describe, it, expect } from "vitest";
import { canDeskDeals, canPrintInventory, canOpenDealerPath } from "./workspace-access";
describe("role-specific workspaces", () => {
  it("salespeople cannot open desking or printing tools", () => {
    expect(canDeskDeals(["consultant"])).toBe(false);
    expect(canPrintInventory(["consultant"])).toBe(false);
    for (const suffix of ["/deals", "/deals/123", "/print", "/inventory-manager"]) expect(canOpenDealerPath(["consultant"], "/d/x"+suffix, "/d/x")).toBe(false);
    expect(canOpenDealerPath(["consultant"], "/d/x/leads", "/d/x")).toBe(true);
  });
  it("inventory managers have printing but no deal desk", () => {
    expect(canPrintInventory(["inventory_staff"])).toBe(true);
    expect(canDeskDeals(["inventory_staff"])).toBe(false);
    expect(canOpenDealerPath(["inventory_staff"], "/d/x/inventory-manager", "/d/x")).toBe(true);
    expect(canOpenDealerPath(["inventory_staff"], "/d/x/leads", "/d/x")).toBe(false);
  });
  it("existing verified managers and owners can desk", () => {
    for (const role of ["owner", "sales_manager"]) expect(canDeskDeals([role])).toBe(true);
    for (const role of ["general_manager", "general_sales_manager", "finance_manager", "platform_admin"]) expect(canDeskDeals([role])).toBe(false);
  });
});