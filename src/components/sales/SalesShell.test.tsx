import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, cleanup, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), user: { id: "disposable-rep" } as { id: string } | null }));
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: mocks.rpc } }));
import { useSalesAccess } from "./SalesShell";
function wrapper({ children }: { children: ReactNode }) { return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>; }
beforeEach(() => { mocks.rpc.mockReset(); mocks.user = { id: "disposable-rep" }; });
afterEach(cleanup);
describe("existing Sales authorization wiring", () => {
  it("claims only the database's exact-email approval before reading role and directory", async () => {
    mocks.rpc.mockImplementation(async (name: string) => ({ error: null, data: name === "diq_sales_role" ? "rep" : name === "diq_sales_directory" ? [] : { status: "granted" } }));
    const { result } = renderHook(useSalesAccess, { wrapper });
    await waitFor(() => expect(result.current.data?.role).toBe("rep"));
    expect(mocks.rpc.mock.calls.map(call => call[0])).toEqual(["diq_sales_claim_preapproval", "diq_sales_role", "diq_sales_directory"]);
    expect(mocks.rpc).toHaveBeenCalledWith("diq_sales_role", { _uid: "disposable-rep" });
  });
  it("does not turn a provisioning failure into a misleading permission denial", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: new Error("claim unavailable") });
    const { result } = renderHook(useSalesAccess, { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
  });
  it("denies a signed-in user without CRM permission before reading directory data", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: null });
    const { result } = renderHook(useSalesAccess, { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
    expect(mocks.rpc).not.toHaveBeenCalledWith("diq_sales_directory");
  });
  it("makes no access calls for anonymous users", () => {
    mocks.user = null; renderHook(useSalesAccess, { wrapper }); expect(mocks.rpc).not.toHaveBeenCalled();
  });
});