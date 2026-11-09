import { describe, it, expect } from "vitest";
import { canManageTeam, teamForRoles } from "./team";
describe("AI Team access and release statuses", () => {
  it("salespeople cannot open Desk or manager configurations", () => {
    expect(teamForRoles(["consultant"]).map(a => a.id)).toEqual(["sales", "bdc", "marketing"]);
    expect(canManageTeam(["consultant"])).toBe(false);
  });
  it("owner and manager can access management tools", () => {
    for (const role of ["owner", "sales_manager"]) {
      expect(canManageTeam([role])).toBe(true);
      expect(teamForRoles([role]).map(a => a.id)).toContain("desk");
    }
  });
  it("no membership grants no team", () => expect(teamForRoles([])).toEqual([]));
  it("outbound remains disabled and public Dave needs setup", () => {
    expect(teamForRoles(["owner"]).find(a => a.id === "follow-up")?.status).toBe("Disabled");
    expect(teamForRoles(["owner"]).find(a => a.id === "dave")?.status).toBe("Needs setup");
  });
});