import { describe, it, expect } from "vitest";
import { customerDisplayBlocker, customerSeesPriceAndPhotos, isOwner } from "./customer-display";
const base = { status: "available", missing_since: null, public_visible: false };
describe("Show to customers", () => {
  it("only owners may change it", () => { expect(isOwner(["owner"])).toBe(true); expect(isOwner(["sales_manager", "inventory_staff"])).toBe(false); });
  it("allows turning on for active available inventory", () => expect(customerDisplayBlocker(base, true)).toBeNull());
  it("blocks turning on sold, hidden or pending vehicles", () => { for (const status of ["sold", "hidden", "pending", "in_transit"]) expect(customerDisplayBlocker({ ...base, status }, true)).not.toBeNull(); });
  it("blocks turning on a vehicle missing from the latest import", () => expect(customerDisplayBlocker({ ...base, missing_since: "2026-11-19" }, true)).not.toBeNull());
  it("always allows turning off", () => expect(customerDisplayBlocker({ ...base, status: "sold", public_visible: true }, false)).toBeNull());
  it("customer sees price/photos only when shown and active", () => { expect(customerSeesPriceAndPhotos(base)).toBe(false); expect(customerSeesPriceAndPhotos({ ...base, public_visible: true })).toBe(true); });
});
