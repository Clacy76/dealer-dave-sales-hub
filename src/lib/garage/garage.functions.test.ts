import { beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ verified: vi.fn(), rpc: vi.fn(), list: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => { const b = { inputValidator: () => b, middleware: () => b, handler: (fn: unknown) => fn }; return b; } }));
vi.mock("@tanstack/react-start/server", () => ({ setResponseHeader: vi.fn() }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/consumer/qr-entry.server", () => ({ requireVerifiedShopper: m.verified }));
vi.mock("./garage.server", () => ({ listGarage: m.list }));
import { garageList, garageNote, garageRemove, garageSave } from "./garage.functions";

type Handler = (a: { data: Record<string, unknown>; context: { supabase: { rpc: typeof m.rpc } } }) => Promise<unknown>;
const call = (fn: unknown, data: Record<string, unknown>) => (fn as Handler)({ data, context: { supabase: { rpc: m.rpc } } });
const id = "11111111-1111-4111-8111-111111111111";

describe("my garage server functions", () => {
  beforeEach(() => { m.verified.mockReset().mockResolvedValue({ id: "u", email: "a@b.c" }); m.rpc.mockReset(); m.list.mockReset(); });
  it("refuses every action before any database call when the email is not verified", async () => {
    m.verified.mockRejectedValue(new Error("Verify your email before chatting"));
    for (const [fn, data] of [[garageSave, { token: "aaaaaaaaaaaaaaa1" }], [garageList, { store: null }], [garageNote, { id, note: "x" }], [garageRemove, { id }]] as const)
      await expect(call(fn, data)).rejects.toThrow(/Verify your email/);
    expect(m.rpc).not.toHaveBeenCalled(); expect(m.list).not.toHaveBeenCalled();
  });
  it("saves by link code only and reports a repeat save as not new", async () => {
    m.rpc.mockResolvedValueOnce({ data: { id, created: true }, error: null }).mockResolvedValueOnce({ data: { id, created: false }, error: null });
    expect(await call(garageSave, { token: "aaaaaaaaaaaaaaa1" })).toEqual({ id, created: true });
    expect(await call(garageSave, { token: "aaaaaaaaaaaaaaa1" })).toEqual({ id, created: false });
    expect(m.rpc).toHaveBeenCalledWith("garage_save", { _token: "aaaaaaaaaaaaaaa1" });
  });
  it("shows the garage's own refusal and hides other database errors", async () => {
    m.rpc.mockResolvedValueOnce({ data: null, error: { message: "This vehicle is not in your garage" } });
    await expect(call(garageNote, { id, note: "x" })).rejects.toThrow("This vehicle is not in your garage");
    m.rpc.mockResolvedValueOnce({ data: null, error: { message: 'permission denied for table "shopper_garage_vehicles"' } });
    await expect(call(garageRemove, { id })).rejects.toThrow("This car could not be removed. Please try again.");
  });
  it("lists through the caller's own session with the store link code", async () => {
    m.list.mockResolvedValue([]);
    await call(garageList, { store: "aaaaaaaaaaaaaaa1" });
    expect(m.list).toHaveBeenCalledWith({ rpc: m.rpc }, "aaaaaaaaaaaaaaa1");
  });
});
