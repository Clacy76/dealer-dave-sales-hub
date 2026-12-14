import { describe, it, expect } from "vitest";
import { canDeskDeals, canPrintInventory, canOpenDealerPath, isConsultantDealerPath } from "./workspace-access";
describe("role-specific workspaces", () => {
  it('all assigned dealership roles can open internal chat without gaining management', () => {
    for (const role of ['owner','sales_manager','consultant','inventory_staff']) expect(canOpenDealerPath([role], '/d/x/internal-chat', '/d/x')).toBe(true);
    expect(canOpenDealerPath([], '/d/x/internal-chat', '/d/x')).toBe(false);
    expect(canDeskDeals(['consultant'])).toBe(false);
    expect(isConsultantDealerPath('/d/x/internal-chat', '/d/x')).toBe(true);
  });
  it("consultants can reach Trade-Ins and Inspect Vehicle through both layout checks", () => {
    for (const suffix of ["/trade-ins", "/inspect"]) {
      expect(canOpenDealerPath(["consultant"], "/d/x" + suffix, "/d/x")).toBe(true);
      expect(isConsultantDealerPath("/d/x" + suffix, "/d/x")).toBe(true);
      expect(canOpenDealerPath([], "/d/x" + suffix, "/d/x")).toBe(false);
    }
  });
  it("shared consultant paths do not grant management or another dealership shell", () => {
    for (const suffix of ["/deals", "/settings", "/team", "/integrations", "/trade-ins-admin", "/inspect-admin"]) {
      expect(isConsultantDealerPath("/d/x" + suffix, "/d/x")).toBe(false);
      expect(canOpenDealerPath(["consultant"], "/d/x" + suffix, "/d/x")).toBe(false);
    }
    expect(isConsultantDealerPath("/d/other/inspect", "/d/x")).toBe(false);
  });
  it("salespeople cannot open desking or printing tools", () => {
    expect(canDeskDeals(["consultant"])).toBe(false);
    expect(canPrintInventory(["consultant"])).toBe(false);
    for (const suffix of ["/deals", "/deals/123", "/print", "/inventory-manager"]) expect(canOpenDealerPath(["consultant"], "/d/x"+suffix, "/d/x")).toBe(false);
    expect(canOpenDealerPath(["consultant"], "/d/x/leads", "/d/x")).toBe(true);
  });
  it("inventory QR portal links follow print capability even in the consultant workspace", () => {
    expect(canPrintInventory(["consultant"])).toBe(false);
    expect(canPrintInventory(["consultant", "inventory_staff"])).toBe(true);
    expect(canPrintInventory(["owner"])).toBe(true);
    expect(canPrintInventory(["sales_manager"])).toBe(true);
    expect(canPrintInventory([])).toBe(false);
  });
  it("inventory managers have printing but no deal desk", () => {
    expect(canPrintInventory(["inventory_staff"])).toBe(true);
    expect(canDeskDeals(["inventory_staff"])).toBe(false);
    expect(canOpenDealerPath(["inventory_staff"], "/d/x/inventory-manager", "/d/x")).toBe(true);
    expect(canOpenDealerPath(["inventory_staff"], "/d/x/leads", "/d/x")).toBe(false);
  });
  it("existing verified managers and owners can desk", () => {
    for (const role of ["owner", "sales_manager"]) expect(canDeskDeals([role])).toBe(true);
    for (const role of ["general_manager", "general_sales_manager", "finance_manager"]) expect(canDeskDeals([role])).toBe(true);
    expect(canDeskDeals(["platform_admin"])).toBe(false);
  });
  it.each(["sales_manager", "general_manager", "general_sales_manager"])("%s retains every named management destination only inside the assigned dealership", role => {
    for (const suffix of ["", "/team", "/deals", "/leads", "/inventory", "/m/reports"]) {
      expect(canOpenDealerPath([role], "/d/x" + suffix, "/d/x")).toBe(true);
      expect(canOpenDealerPath([role], "/d/other" + suffix, "/d/x")).toBe(false);
    }
  });
  it("salesperson role never inherits management destinations", () => {
    for (const suffix of ["", "/team", "/deals", "/m/reports", "/inventory-manager"]) {
      expect(canOpenDealerPath(["consultant"], "/d/x" + suffix, "/d/x")).toBe(false);
    }
    expect(canOpenDealerPath(["consultant"], "/d/x/leads", "/d/x")).toBe(true);
  });
  it("a server-verified platform administrator opens every dealership page without a membership", () => {
    for (const suffix of ["", "/leads", "/deals", "/print", "/inventory-manager", "/settings", "/team"]) {
      expect(canOpenDealerPath([], "/d/x" + suffix, "/d/x", true)).toBe(true);
    }
  });
  it("rates and incentives open for dealership managers only", () => {
    for (const role of ["owner", "general_manager", "general_sales_manager", "sales_manager", "finance_manager"]) expect(canOpenDealerPath([role], "/d/x/offers", "/d/x")).toBe(true);
    for (const role of ["consultant", "inventory_staff"]) expect(canOpenDealerPath([role], "/d/x/offers", "/d/x")).toBe(false);
    expect(canOpenDealerPath([], "/d/x/offers", "/d/x", true)).toBe(true);
  });
  it("rejects paths outside the exact dealership even for managers and verified platform administrators", () => {
    for (const path of ["/d/other/team", "/d/x-other/team", "/sales", "/c/x/profile"]) {
      expect(canOpenDealerPath(["owner"], path, "/d/x")).toBe(false);
      expect(canOpenDealerPath([], path, "/d/x", true)).toBe(false);
    }
  });
  it("platform administrator entry never leaks into membership-role helpers", () => {
    expect(canOpenDealerPath([], "/d/x/deals", "/d/x")).toBe(false);
    expect(canOpenDealerPath(["consultant"], "/d/x/settings", "/d/x", false)).toBe(false);
    expect(canDeskDeals([])).toBe(false);
    expect(canPrintInventory([])).toBe(false);
  });
});