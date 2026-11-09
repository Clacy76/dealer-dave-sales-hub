import { describe, it, expect, vi } from "vitest";
import { canUseAgent, canUseExecutive } from "./access";
describe("server AI role authorization", () => {
  it("Executive requires an active owner, manager or salesperson role, not client claims", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: true, error: null });
    expect(await canUseExecutive({ rpc }, "staff", "dealer")).toBe(true);
    expect(rpc).toHaveBeenCalledWith("has_dealership_role", { _user_id: "staff", _dealership_id: "dealer", _roles: ["owner", "sales_manager", "salesperson"] });
    rpc.mockResolvedValue({ data: false, error: null });
    expect(await canUseExecutive({ rpc }, "inventory-only", "dealer")).toBe(false);
    rpc.mockResolvedValue({ data: true, error: { message: "offline" } });
    expect(await canUseExecutive({ rpc }, "owner", "dealer")).toBe(false);
  });
  it("rejects cross-dealer non-members", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: false, error: null });
    expect(await canUseAgent({ rpc }, "sales-user", "other-dealer", "sales")).toBe(false);
  });
  it("requires manager not generic staff for Desk", async () => {
    const rpc = vi.fn().mockResolvedValueOnce({ data: true, error: null }).mockResolvedValueOnce({ data: false, error: null });
    expect(await canUseAgent({ rpc }, "inventory-user", "dealer", "desk")).toBe(false);
    expect(rpc).toHaveBeenLastCalledWith("is_dealer_manager", { _u: "inventory-user", _d: "dealer" });
  });
  it("allows a verified manager and fails closed on role errors", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: true, error: null });
    expect(await canUseAgent({ rpc }, "manager", "dealer", "desk")).toBe(true);
    rpc.mockResolvedValue({ data: true, error: { message: "unavailable" } });
    expect(await canUseAgent({ rpc }, "manager", "dealer", "desk")).toBe(false);
  });
});