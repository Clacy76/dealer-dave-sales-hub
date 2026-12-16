import { beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ rpc: vi.fn(), verified: vi.fn(), turn: vi.fn(), start: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => { const b = { inputValidator: () => b, middleware: () => b, handler: (fn: unknown) => fn }; return b; } }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc: m.rpc }) }));
vi.mock("@/lib/consumer/qr-entry.server", () => ({ requireQrShopperRequest: m.verified, requireQrShopper: vi.fn() }));
vi.mock("@/lib/dave/vehicle-chat-turn.server", () => ({ runVehicleChatTurn: m.turn, startVehicleChat: m.start, clean: (x: string) => x, publicClient: () => ({ rpc: m.rpc }) }));
import { guestPolicy, requireVehicleShopper } from "./guest.server";
import { guestVehicleChatStart, guestVehicleChatTurn } from "@/lib/dave/vehicle-chat.functions";

const secret = "a".repeat(64), session = "b".repeat(64), token = "478afec8180147ba";
type Turn = (a: { data: { secret: string; message: string; lang: "en" | "es"; session?: string } }) => Promise<{ gate: string | null; reply: string | null; replies: number; limit: number }>;
const turn = guestVehicleChatTurn as unknown as Turn;
const start = guestVehicleChatStart as unknown as (a: { data: { token: string; lang: "en" | "es" } }) => Promise<unknown>;
function store(policy: unknown, turns = 0, submitted = false) {
  m.rpc.mockImplementation(async (name: string) => ({ error: null, data: name === "vehicle_chat_get" ? { token, turns, submitted } : name === "lot_guest_policy" ? policy : true }));
}
beforeEach(() => {
  vi.clearAllMocks(); vi.stubEnv("SUPABASE_URL", "https://fixture.invalid"); vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "fixture");
  m.verified.mockRejectedValue(new Error("Verify your email before chatting"));
  m.turn.mockResolvedValue({ reply: "Answer", activeToken: token }); m.start.mockResolvedValue({ secret, greeting: "Hi" });
});

describe("guest chat is limited by the server, not the page", () => {
  it("answers a guest under the store's limit and counts the reply on their visit with topic tags only", async () => {
    store({ mode: "progressive", limit: 5 }, 4);
    const r = await turn({ data: { secret, message: "How much is it?", lang: "en", session } });
    expect(r).toMatchObject({ gate: null, reply: "Answer", replies: 5, limit: 5 });
    expect(m.rpc).toHaveBeenCalledWith("lot_guest_exchange", { _session: session, _chat: secret, _topics: ["price"] });
  });
  it("stops before the sixth question without generating a reply", async () => {
    store({ mode: "progressive", limit: 5 }, 5);
    expect(await turn({ data: { secret, message: "One more?", lang: "en" } })).toMatchObject({ gate: "save_prompt", reply: null });
    expect(m.turn).not.toHaveBeenCalled();
  });
  it("stops before a personalized action even under the limit, and after the chat was handed to the team", async () => {
    store({ mode: "progressive", limit: 5 }, 1);
    expect((await turn({ data: { secret, message: "Book me a test drive", lang: "en" } })).gate).toBe("save_prompt");
    store({ mode: "open", limit: 5 }, 1, true);
    expect((await turn({ data: { secret, message: "Hello", lang: "en" } })).gate).toBe("save_prompt");
    expect(m.turn).not.toHaveBeenCalled();
  });
  it("follows the store's own edited limit", async () => {
    store({ mode: "progressive", limit: 2 }, 2);
    expect((await turn({ data: { secret, message: "Colors?", lang: "en" } })).gate).toBe("save_prompt");
  });
  it("never lets a guest chat at a strict store, and treats an unreadable setting as strict", async () => {
    store({ mode: "strict", limit: 5 });
    await expect(start({ data: { token, lang: "en" } })).rejects.toThrow("Verify your email");
    expect((await turn({ data: { secret, message: "Hi", lang: "en" } })).gate).toBe("verify_first");
    m.rpc.mockResolvedValue({ error: { message: "down" }, data: null });
    expect(await guestPolicy("vehicle_qr", token)).toEqual({ mode: "strict", limit: 1 });
    expect(m.start).not.toHaveBeenCalled(); expect(m.turn).not.toHaveBeenCalled();
  });
  it("starts a guest chat where the store allows it", async () => {
    store({ mode: "progressive", limit: 5 });
    await expect(start({ data: { token, lang: "es" } })).resolves.toEqual({ secret, greeting: "Hi" });
  });
});

describe("guest inventory browsing", () => {
  it("is allowed with a live chat at a progressive store and refused at a strict one", async () => {
    store({ mode: "progressive", limit: 5 });
    await expect(requireVehicleShopper(secret)).resolves.toBeUndefined();
    store({ mode: "strict", limit: 5 });
    await expect(requireVehicleShopper(secret)).rejects.toThrow("Verify your email");
  });
  it("is refused when the chat has expired", async () => {
    m.rpc.mockResolvedValue({ error: { message: "Chat expired" }, data: null });
    await expect(requireVehicleShopper(secret)).rejects.toThrow("Chat expired");
  });
  it("keeps the verified path first", async () => {
    m.verified.mockResolvedValue({ id: "u", email: "a@b.c" });
    await requireVehicleShopper(secret);
    expect(m.rpc).not.toHaveBeenCalled();
  });
});
