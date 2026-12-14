import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { clearCacheOnIdentityChange } from "@/lib/auth-cache";
import { parseSalesListSearch, useSalesListSession } from "./list-session";

describe("Sales list navigation cache", () => {
  it("retains list view and filters across navigation but isolates accounts and roles", () => {
    const client = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const first = renderHook(() => useSalesListSession("curtis", "manager"), { wrapper });
    act(() => first.result.current.set({ view: "find", q: "Plano", stage: "contacted", rep: "rep-1", results: [] }));
    first.unmount();
    const next = renderHook(() => useSalesListSession("curtis", "manager"), { wrapper });
    expect(next.result.current.state).toMatchObject({ view: "find", q: "Plano", stage: "contacted", rep: "rep-1", results: [] });
    const other = renderHook(() => useSalesListSession("other", "manager"), { wrapper });
    expect(other.result.current.state.results).toBeNull();
    const changedRole = renderHook(() => useSalesListSession("curtis", "rep"), { wrapper });
    expect(changedRole.result.current.state.results).toBeNull();
    next.unmount(); other.unmount(); changedRole.unmount();
    clearCacheOnIdentityChange(client, "curtis", null);
    const signedInAgain = renderHook(() => useSalesListSession("curtis", "manager"), { wrapper });
    expect(signedInAgain.result.current.state.results).toBeNull();
  });
  it("accepts only string list URL fields without discarding other search choices", () => {
    expect(parseSalesListSearch({ view: "find", q: "Plano", stage: "contacted", rep: 7, redirect: "https://example.com" }))
      .toEqual({ view: "find", q: "Plano", stage: "contacted" });
  });
});