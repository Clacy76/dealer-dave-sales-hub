import { describe, expect, it, vi } from "vitest";
import { prepareTeamCards } from "./prepare-team-cards";

describe("existing active team card preparation", () => {
  it.each(["owner", "general_manager", "general_sales_manager", "sales_manager", "finance_manager"])("prepares the team for %s using the authorized RPC", async role => {
    const prepare = vi.fn(async () => ({ error: null }));
    expect(await prepareTeamCards([role], prepare)).toBe(true);
    expect(prepare).toHaveBeenCalledTimes(1);
  });
  it.each([{ roles: [] }, { roles: ["consultant"] }, { roles: ["inventory_staff"] }])("does not request team writes for non-manager roles $roles", async ({ roles }) => {
    const prepare = vi.fn(async () => ({ error: null }));
    expect(await prepareTeamCards(roles, prepare)).toBe(false);
    expect(prepare).not.toHaveBeenCalled();
  });
  it("keeps a rejected preparation visible instead of reporting success", async () => {
    await expect(prepareTeamCards(["owner"], async () => ({ error: { message: "Active dealership Owner or Admin access required" } }))).rejects.toThrow("Active dealership Owner or Admin access required");
  });
});