import { describe, expect, it } from "vitest";
import { withSalesCrmNav } from "./navigation";

describe("direct Sales CRM navigation", () => {
  const nav = [{ to: "/sales", label: "Team Leads" }, { to: "/sales/cards", label: "Cards & Lanyards" }];
  it.each(["rep", "manager"])("adds direct CRM access for verified %s while preserving tools", (role) => {
    expect(withSalesCrmNav(nav, role)).toEqual([
      { to: "/sales", label: "Sales CRM" },
      { to: "/sales?view=leads", label: "Team Leads" },
      { to: "/sales/cards", label: "Cards & Lanyards" },
    ]);
  });
  it.each([null, undefined, "owner", "consultant", "platform_admin"])("does not infer Sales authorization from %s", (role) => {
    expect(withSalesCrmNav(nav, role)).toEqual(nav);
  });
  it("does not duplicate the direct entry", () => {
    const once = withSalesCrmNav(nav, "manager");
    expect(withSalesCrmNav(once, "manager")).toEqual(once);
  });
  it("lets a database-verified platform administrator reach the existing MFA gate", () => {
    expect(withSalesCrmNav(nav, null, true)[0]).toEqual({ to: "/sales", label: "Sales CRM" });
  });
});