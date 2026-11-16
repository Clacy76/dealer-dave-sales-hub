import { describe, expect, it } from "vitest";
import { parseGoal, viewOptions, viewScope } from "./view-as";

describe("dashboard view switcher", () => {
  it("owner can preview owner, manager and salesperson", () => expect(viewOptions(["owner"])).toEqual(["owner", "manager", "salesperson"]));
  it("manager can preview manager and salesperson, never owner", () => expect(viewOptions(["sales_manager"])).toEqual(["manager", "salesperson"]));
  it("salesperson only sees salesperson view, own records", () => {
    expect(viewOptions(["consultant"])).toEqual(["salesperson"]);
    expect(viewScope(["consultant"], "owner", "me", "someone")).toMatchObject({ view: "salesperson", filterUser: "me", canEditGoals: false, canPickPerson: false });
  });
  it("owner previewing a salesperson filters to that person and cannot edit goals", () =>
    expect(viewScope(["owner"], "salesperson", "me", "rep1")).toMatchObject({ storeWide: false, filterUser: "rep1", canEditGoals: false }));
  it("manager view is store-wide with goal editing", () => expect(viewScope(["sales_manager"], "manager", "me", null)).toMatchObject({ storeWide: true, filterUser: null, canEditGoals: true }));
  it("goal parsing", () => { expect(parseGoal("")).toBeNull(); expect(parseGoal("12.5")).toBe(12.5); expect(parseGoal("12.3")).toBe("invalid"); expect(parseGoal("-1")).toBe("invalid"); });
});
