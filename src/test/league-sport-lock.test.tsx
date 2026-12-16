import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useLeagueSport } from "@/lib/league/sport";

const api = vi.hoisted(() => ({ sport: "football", rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: api.rpc } }));

describe("shared league sport hook", () => {
  afterEach(() => { api.sport = "football"; api.rpc.mockReset(); });

  it("reads the locked week and sends a manager change through the dealership/week RPC", async () => {
    api.rpc.mockImplementation(async (name: string, args: { _sport?: string }) => {
      if (name === "league_set_sport") api.sport = args._sport!;
      return { data: api.sport, error: null };
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useLeagueSport("store-1", "2026-12-14"), { wrapper });
    await waitFor(() => expect(result.current.sport).toBe("football"));
    expect(api.rpc).toHaveBeenCalledWith("league_game_sport", { _d: "store-1", _week: "2026-12-14" });

    act(() => result.current.setSport("baseball"));
    await waitFor(() => expect(result.current.sport).toBe("baseball"));
    expect(api.rpc).toHaveBeenCalledWith("league_set_sport", { _d: "store-1", _sport: "baseball", _week: "2026-12-14" });
  });

  it("surfaces a rejected manager change without pretending it saved", async () => {
    api.rpc.mockImplementation(async (name: string) => name === "league_set_sport"
      ? { data: null, error: new Error("Only a manager can change the game") }
      : { data: "football", error: null });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useLeagueSport("store-1"), { wrapper });
    await waitFor(() => expect(result.current.sport).toBe("football"));
    act(() => result.current.setSport("baseball"));
    await waitFor(() => expect(result.current.error).toBe("Only a manager can change the game"));
    expect(result.current.sport).toBe("football");
  });
});
