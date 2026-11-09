import { describe, expect, it, vi } from "vitest";
import { claimTouches, finishTouch } from "./lease";
describe("exclusive SQL lease contract", () => {
  it("missing migration fails closed instead of using old attempt-counter claim", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: "function not found" } });
    await expect(claimTouches({ rpc }, "dealer")).rejects.toThrow(/no touches processed/);
    expect(rpc).toHaveBeenCalledOnce();
  });
  it("stale claim cannot complete a touch", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: false, error: null });
    await expect(finishTouch({ rpc }, { id: "touch", claim_token: "stale", channel: "phone", lease_expires_at: "expired" }, "held", "paused")).rejects.toThrow(/lease lost/);
    expect(rpc).toHaveBeenCalledWith("followup_finish", { _touch: "touch", _claim: "stale", _status: "held", _reason: "paused" });
  });
});