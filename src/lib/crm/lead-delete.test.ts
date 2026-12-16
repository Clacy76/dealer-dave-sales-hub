import { describe, expect, it } from "vitest";
import { canDeleteLeads, leadDeleteError } from "./lead-delete";

describe("who is offered lead delete", () => {
  it("offers it to every manager-level store role", () => {
    for (const role of ["owner", "general_manager", "general_sales_manager", "sales_manager", "finance_manager"]) expect(canDeleteLeads([role], false)).toBe(true);
  });
  it("never offers it to the sales team or inventory staff", () => {
    expect(canDeleteLeads(["consultant"], false)).toBe(false);
    expect(canDeleteLeads(["inventory_staff"], false)).toBe(false);
    expect(canDeleteLeads([], false)).toBe(false);
  });
  it("offers it to a verified platform administrator without a store role", () => {
    expect(canDeleteLeads([], true)).toBe(true);
  });
  it("explains a refusal without claiming a change", () => {
    expect(leadDeleteError({ code: "42501" })).toMatch(/manager or administrator/);
    expect(leadDeleteError({ code: "P0002" })).toMatch(/already deleted or restored/);
  });
});
