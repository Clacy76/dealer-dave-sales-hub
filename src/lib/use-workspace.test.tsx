import { afterEach, describe, expect, it, vi } from "vitest";
import { renderHook, cleanup } from "@testing-library/react";
const state = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@tanstack/react-query", async () => ({ ...await vi.importActual("@tanstack/react-query"), useQuery: state.query }));
vi.mock("./auth", () => ({ useAuth: () => ({ user: { id: "principal" } }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/lib/admin/workspace-access.functions", () => ({ platformWorkspaceAccess: vi.fn() }));
import { useWorkspace } from "./use-workspace";
afterEach(() => { cleanup(); state.query.mockReset(); });
describe("destination role resolution", () => {
  it("uses only destination memberships and ignores a disabled cached platform result", () => {
    state.query.mockReturnValueOnce({ isSuccess: true, isLoading: false, data: [{ dealership_id: "hiline", role: "owner" }, { dealership_id: "richardson", role: "consultant" }] })
      .mockReturnValueOnce({ isLoading: false, data: { id: "richardson" } })
      .mockReturnValueOnce({ isPending: false, data: { allowed: true, reason: null } });
    const { result } = renderHook(() => useWorkspace("richardson"));
    expect(result.current.roles).toEqual(["consultant"]);
    expect(result.current.platformAdmin).toBe(false);
    expect(state.query.mock.calls[2]?.[0]).toEqual(expect.objectContaining({ enabled: false }));
  });
  it("does not turn a failed membership read into platform authority", () => {
    state.query.mockReturnValueOnce({ isSuccess: false, isLoading: false, isError: true })
      .mockReturnValueOnce({ isLoading: false, data: { id: "richardson" } })
      .mockReturnValueOnce({ isPending: false, data: { allowed: true, reason: null } });
    const { result } = renderHook(() => useWorkspace("richardson"));
    expect(result.current.roles).toEqual([]);
    expect(result.current.platformAdmin).toBe(false);
  });
  it("preserves the independently server-verified platform path only after a successful no-membership read", () => {
    state.query.mockReturnValueOnce({ isSuccess: true, isLoading: false, data: [] })
      .mockReturnValueOnce({ isLoading: false, data: { id: "richardson" } })
      .mockReturnValueOnce({ isPending: false, data: { allowed: true, reason: null } });
    const { result } = renderHook(() => useWorkspace("richardson"));
    expect(result.current.roles).toEqual([]);
    expect(result.current.platformAdmin).toBe(true);
    expect(state.query.mock.calls[2]?.[0]).toEqual(expect.objectContaining({ enabled: true }));
  });
  it("opens an administrator-granted store as owner only after two-step verification", () => {
    const rows = [{ dealership_id: "richardson", role: "owner", platform_granted: true }];
    state.query.mockReturnValueOnce({ isSuccess: true, isLoading: false, data: rows })
      .mockReturnValueOnce({ isLoading: false, data: { id: "richardson" } })
      .mockReturnValueOnce({ isPending: false, isSuccess: true, data: { allowed: false, reason: "mfa" } });
    const blocked = renderHook(() => useWorkspace("richardson")).result.current;
    expect(blocked.roles).toEqual([]);
    expect(blocked.platformAdmin).toBe(false);
    expect(blocked.platformReason).toBe("mfa");
    state.query.mockReset();
    state.query.mockReturnValueOnce({ isSuccess: true, isLoading: false, data: rows })
      .mockReturnValueOnce({ isLoading: false, data: { id: "richardson" } })
      .mockReturnValueOnce({ isPending: false, isSuccess: true, data: { allowed: true, reason: null } });
    const open = renderHook(() => useWorkspace("richardson")).result.current;
    expect(open.roles).toEqual(["owner"]);
    expect(open.platformAdmin).toBe(true);
  });
});
