import { beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ filters: [] as Array<[string, unknown]>, error: null as { message: string } | null, data: { id: "invite" } as { id: string } | null }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (table: string) => {
  if (table !== "invitations") throw new Error("Must not delete profiles or clients");
  const chain = {
    delete: () => chain,
    eq: (key: string, value: unknown) => { state.filters.push([key, value]); return chain; },
    is: (key: string, value: unknown) => { state.filters.push([key, value]); return chain; },
    select: () => chain,
    maybeSingle: async () => ({ data: state.data, error: state.error }),
  };
  return chain;
} } }));
import { removePendingInvitation } from "./remove-invitation";
describe("pending team invitation removal", () => {
  beforeEach(() => { state.filters = []; state.error = null; state.data = { id: "invite" }; });
  it("only removes the exact current-dealer unaccepted invitation", async () => {
    await removePendingInvitation("dealer", "invite");
    expect(state.filters).toEqual([["id", "invite"], ["dealership_id", "dealer"], ["accepted_at", null]]);
  });
  it("does not report an accepted or inaccessible invitation as removed", async () => {
    state.data = null;
    await expect(removePendingInvitation("dealer", "invite")).rejects.toThrow("no longer pending");
  });
  it("keeps authorization failures visible", async () => {
    state.error = { message: "Permission denied" };
    await expect(removePendingInvitation("dealer", "invite")).rejects.toThrow("Permission denied");
  });
});