import { beforeEach, describe, expect, it } from "vitest";
import { allowedViewpoints, clearAllViewpoints, isManagementView, managementPath, readViewpoint, resolveViewpoint, salespersonCanStay, salespersonPath, viewpointDestination, writeViewpoint } from "./workspace-viewpoint";
import { managementNav } from "./workspace-nav";
import { salespersonNav } from "./workspace-access";

describe("dealership viewpoint", () => {
  beforeEach(() => sessionStorage.clear());
  it("offers only viewpoints the person's own roles authorize", () => {
    expect(allowedViewpoints(["owner"])).toEqual(["owner", "manager", "salesperson"]);
    expect(allowedViewpoints(["general_manager"])).toEqual(["owner", "manager", "salesperson"]);
    expect(allowedViewpoints(["sales_manager"])).toEqual(["manager", "salesperson"]);
    expect(allowedViewpoints(["finance_manager", "consultant"])).toEqual(["manager", "salesperson"]);
    expect(allowedViewpoints(["consultant"])).toEqual(["salesperson"]);
    expect(allowedViewpoints(["inventory_staff"])).toEqual(["inventory"]);
    expect(allowedViewpoints(["inventory_staff", "consultant"])).toEqual(["inventory", "salesperson"]);
    expect(allowedViewpoints([])).toEqual([]);
    expect(allowedViewpoints([], true)).toEqual(["platform", "salesperson"]);
    expect(allowedViewpoints(["consultant"], true)).toEqual(["salesperson"]);
  });
  it("keeps a salesperson-only login in their own view with no management viewpoint offered", () => {
    const own = allowedViewpoints(["consultant"]);
    expect(own).toEqual(["salesperson"]);
    expect(own.some(isManagementView)).toBe(false);
    expect(resolveViewpoint("manager", own)).toBe("salesperson");
  });
  it("gives every salesperson sidebar a way back to the dashboard", () => {
    expect(salespersonNav("a")[0]).toEqual({ to: "/c/a", label: "Dashboard" });
    expect(salespersonNav("a", true)[0]).toEqual({ to: "/d/a", label: "Dashboard" });
  });
  it("keeps an explicit choice, and falls back to the person's own highest view when it is not authorized", () => {
    expect(resolveViewpoint("salesperson", ["owner", "manager", "salesperson"])).toBe("salesperson");
    expect(resolveViewpoint(null, ["manager", "salesperson"])).toBe("manager");
    expect(resolveViewpoint("owner", ["salesperson"])).toBe("salesperson");
    expect(resolveViewpoint("manager", [])).toBeNull();
  });
  it("stores the choice per person and dealership and forgets all of them on sign-out", () => {
    writeViewpoint("u1", "a", "salesperson"); writeViewpoint("u1", "b", "manager"); sessionStorage.setItem("other", "kept");
    expect(readViewpoint("u1", "a")).toBe("salesperson"); expect(readViewpoint("u1", "b")).toBe("manager");
    expect(readViewpoint("u2", "a")).toBeNull(); expect(readViewpoint("u1", "c")).toBeNull();
    sessionStorage.setItem("diq-viewpoint:u1:c", "superuser"); expect(readViewpoint("u1", "c")).toBeNull();
    clearAllViewpoints();
    expect(readViewpoint("u1", "a")).toBeNull(); expect(readViewpoint("u1", "b")).toBeNull(); expect(sessionStorage.getItem("other")).toBe("kept");
  });
  it("maps tools between the two addresses only within the same dealership", () => {
    expect(salespersonPath("/d/a/inventory", "a")).toBe("/c/a/inventory");
    expect(salespersonPath("/d/a/calendar", "a")).toBe("/c/a/calendar");
    expect(salespersonPath("/d/a/inventory/import", "a")).toBeNull();
    expect(salespersonPath("/d/b/calendar", "a")).toBeNull();
    expect(managementPath("/c/a/leads/x", "a")).toBe("/d/a/leads/x");
    expect(managementPath("/c/a/handoffs", "a")).toBeNull();
    expect(managementPath("/c/b/leads", "a")).toBeNull();
    expect(salespersonCanStay("/d/a", "a")).toBe(true); expect(salespersonCanStay("/d/a/leads/x", "a")).toBe(true); expect(salespersonCanStay("/d/a/team", "a")).toBe(false);
  });
  it("moves to Leads only when the current page has no place in Salesperson view", () => {
    expect(viewpointDestination("salesperson", "/d/a/team", "a")).toBe("/c/a/leads");
    expect(viewpointDestination("salesperson", "/d/a/leads", "a")).toBeNull();
    expect(viewpointDestination("salesperson", "/c/a/handoffs", "a")).toBeNull();
    expect(viewpointDestination("manager", "/c/a/handoffs", "a")).toBeNull();
  });
  it("lists no internal Sales CRM entry in any dealership navigation", () => {
    const all = [...managementNav("a", ["owner"], false), ...managementNav("a", [], true), ...managementNav("a", ["inventory_staff"], false), ...salespersonNav("a")];
    expect(all.every((n) => /^\/[cd]\/a(\/|$|\?)/.test(n.to))).toBe(true);
    expect(all.some((n) => /sales crm/i.test(n.label))).toBe(false);
  });
});
