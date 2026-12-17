import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const b = { middleware: () => b, inputValidator: () => b, handler: (fn: unknown) => fn }; return b;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
const mocks = vi.hoisted(() => ({ enabled: true, load: vi.fn(), ingest: vi.fn(), direct: vi.fn(), https: vi.fn(), admin: {} }));
vi.mock("../release-gates", () => ({ get LIVE_FEED_INGESTION_ENABLED() { return mocks.enabled; }, requireReleaseGate: (enabled: boolean) => { if (!enabled) throw new Error("Imports paused"); } }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: mocks.admin }));
vi.mock("./ingest.server", () => ({ loadCredential: mocks.load, ingest: mocks.ingest, fetchFeed: mocks.https }));
vi.mock("./sftp-direct.server", () => ({ fetchSftpFeed: mocks.direct }));
import { runFeedNow } from "./feeds.functions";
const data = { sourceId: "source", dealershipId: "dealer" };
function context(over: Record<string, unknown> = {}, manager = true, admin = false, aal = "aal1") {
  const source = { id: "source", dealership_id: "dealer", status: "active", transport: "sftp", last_run_at: null, ...over };
  const chain = { select: () => chain, eq: () => chain, maybeSingle: async () => ({ data: source }) };
  return { userId: "user", claims: { aal }, supabase: { from: () => chain, rpc: async (name: string) => ({ data: name === "has_role" ? admin : manager }) } };
}
const invoke = runFeedNow as unknown as (args: { data: typeof data; context: ReturnType<typeof context> }) => Promise<unknown>;
afterEach(() => { vi.clearAllMocks(); mocks.enabled = true; });
describe("manual SFTP import authorization", () => {
  it.each([
    ["ordinary staff", () => context({}, false), /Only owners/],
    ["another dealership", () => context({ dealership_id: "other" }), /not found for this dealership/],
    ["platform admin without MFA", () => context({}, false, true), /two-step/],
    ["draft source", () => context({ status: "draft" }), /approved, active/],
    ["recent run", () => context({ last_run_at: new Date().toISOString() }), /2 minutes/],
  ] as const)("rejects %s before loading credentials", async (_label, ctx, message) => {
    await expect(invoke({ data, context: ctx() })).rejects.toThrow(message);
    expect(mocks.load).not.toHaveBeenCalled();
    expect(mocks.direct).not.toHaveBeenCalled();
  });
  it("keeps the release lock enforced on the server", async () => {
    mocks.enabled = false;
    await expect(invoke({ data, context: context() })).rejects.toThrow(/paused/);
    expect(mocks.load).not.toHaveBeenCalled();
  });
  it("uses the direct saved SFTP connection through the shared manual importer", async () => {
    mocks.load.mockResolvedValue({ credential: "test-only" });
    mocks.direct.mockResolvedValue({ text: "test", contentType: "text/csv" });
    mocks.ingest.mockImplementation(async (_admin, _source, trigger, load) => ({ trigger, input: await load() }));
    expect(await invoke({ data, context: context() })).toEqual({ trigger: "manual", input: { text: "test", contentType: "text/csv" } });
    expect(mocks.direct).toHaveBeenCalledWith(expect.objectContaining({ id: "source", dealership_id: "dealer" }), "test-only");
    expect(mocks.https).not.toHaveBeenCalled();
  });
});