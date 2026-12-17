import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  const b = { middleware: () => b, inputValidator: () => b, handler: (fn: unknown) => fn }; return b;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
const mocks = vi.hoisted(() => ({ admin: { from: vi.fn() }, fetch: vi.fn(), direct: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: mocks.admin }));
vi.mock("./sftp-preview.server", async importOriginal => ({ ...await importOriginal<typeof import("./sftp-preview.server")>(), fetchSftpPreview: mocks.fetch }));
vi.mock("./sftp-direct.server", async importOriginal => ({ ...await importOriginal<typeof import("./sftp-direct.server")>(), fetchSftpDirect: mocks.direct }));
import { SftpPreviewError } from "./sftp-preview.server";
import { SftpHostKeyNeeded } from "./sftp-direct.server";
import { testSftpConnection } from "./sftp-preview.functions";
type Invoke = (args: { data: { sourceId: string; dealershipId: string }; context: unknown }) => Promise<{ ok: boolean; error?: string; headers?: string[]; totalRows?: number }>;
const invoke = testSftpConnection as unknown as Invoke;
const data = { sourceId: "11111111-1111-4111-8111-111111111111", dealershipId: "22222222-2222-4222-8222-222222222222" };
function context(manager: boolean, platform = false, aal = "aal1", found = true) {
  const eq = vi.fn(); const chain = { select: () => chain, eq, maybeSingle: async () => ({ data: found ? { id: data.sourceId, dealership_id: data.dealershipId, transport: "sftp", sftp_config: {} } : null }) }; eq.mockReturnValue(chain);
  return { userId: "fixture-user", claims: { aal }, supabase: { from: () => chain, rpc: async (name: string) => ({ data: name === "has_role" ? platform : manager }) }, eq };
}
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });
describe("SFTP test authorization", () => {
  it("denies a staff user without dealership management before reading credentials", async () => {
    const result = await invoke({ data, context: context(false) });
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/Only/);
    expect(mocks.admin.from).not.toHaveBeenCalled();
  });
  it("requires MFA for platform administrator fallback", async () => {
    const result = await invoke({ data, context: context(false, true) });
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/two-step/);
    expect(mocks.admin.from).not.toHaveBeenCalled();
  });
  it("requires the source and dealership IDs together before authorization", async () => {
    const ctx = context(true, false, "aal1", false);
    const result = await invoke({ data, context: ctx });
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/not found/);
    expect(ctx.eq).toHaveBeenCalledWith("id", data.sourceId);
    expect(ctx.eq).toHaveBeenCalledWith("dealership_id", data.dealershipId);
    expect(mocks.admin.from).not.toHaveBeenCalled();
  });
  it("connects directly when no preview service is configured, and asks to confirm an unknown server before any fetch", async () => {
    vi.stubEnv("SFTP_PREVIEW_URL", ""); vi.stubEnv("SFTP_PREVIEW_SECRET", "");
    mocks.admin.from.mockImplementation((table: string) => {
      if (table === "feed_source_secrets") return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { credential: "fixture-password" } }) }) }) };
      if (table === "audit_events") return { insert: () => ({ select: () => ({ single: async () => ({ data: { id: "audit-fixture" }, error: null }) }) }) };
      throw new Error("Unexpected database operation");
    });
    mocks.direct.mockRejectedValueOnce(new SftpHostKeyNeeded("ab".repeat(32)));
    const first = await invoke({ data, context: context(true) }) as { ok: boolean; error?: string; hostKey?: string; hostKeyLabel?: string };
    expect(first.ok).toBe(false); expect(first.hostKey).toBe("ab".repeat(32)); expect(first.hostKeyLabel).toMatch(/^SHA256:/);
    mocks.direct.mockResolvedValueOnce({ text: "VIN,Stock\n1HGCM82633A004352,A1", fileName: "sherman.csv", bytes: 35, modifiedAt: 1000 });
    const second = await invoke({ data, context: context(true) });
    expect(second.ok).toBe(true); expect(second.totalRows).toBe(1);
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(mocks.admin.from.mock.calls.map(call => call[0])).not.toContain("vehicles");
  });
  it("lets a manager preview a draft file without any inventory operation", async () => {
    vi.stubEnv("SFTP_PREVIEW_URL", "https://preview.example.com/preview"); vi.stubEnv("SFTP_PREVIEW_SECRET", "fixture-service-secret");
    const audit = { select: () => ({ single: async () => ({ data: { id: "audit-fixture" }, error: null }) }) };
    mocks.admin.from.mockImplementation((table: string) => {
      if (table === "feed_source_secrets") return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { credential: "fixture-password" } }) }) }) };
      if (table === "audit_events") return { insert: () => audit };
      throw new Error("Unexpected database operation");
    });
    mocks.fetch.mockResolvedValue({ text: "VIN,Stock\n1HGCM82633A004352,A1", fileName: "sherman.csv", bytes: 35, modifiedAt: 1000 });
    const result = await invoke({ data, context: context(true) });
    expect(result.ok).toBe(true); expect(result.totalRows).toBe(1); expect(result.headers).toEqual(["VIN", "Stock"]);
    expect(mocks.admin.from.mock.calls.map(call => call[0])).not.toContain("vehicles");
    expect(mocks.admin.from.mock.calls.map(call => call[0])).not.toContain("inventory_imports");
  });
  it("never reads or sends the saved password when the endpoint reads its own server's folder", async () => {
    vi.stubEnv("SFTP_PREVIEW_URL", "https://files.example.com/dealeriq/preview.php"); vi.stubEnv("SFTP_PREVIEW_SECRET", "fixture-service-secret"); vi.stubEnv("SFTP_PREVIEW_MODE", "local");
    mocks.admin.from.mockImplementation((table: string) => {
      if (table === "audit_events") return { insert: () => ({ select: () => ({ single: async () => ({ data: { id: "audit-fixture" }, error: null }) }) }) };
      throw new Error("Unexpected database operation");
    });
    mocks.fetch.mockResolvedValue({ text: "VIN,Stock\n1HGCM82633A004352,A1", fileName: "sherman.csv", bytes: 35, modifiedAt: 1000 });
    const result = await invoke({ data, context: context(true) });
    expect(result.ok).toBe(true);
    expect(mocks.admin.from.mock.calls.map(call => call[0])).not.toContain("feed_source_secrets");
    expect(mocks.fetch.mock.calls[0]?.[1]).toBe(""); expect(mocks.fetch.mock.calls[0]?.[2]).toMatchObject({ local: true });
  });
  it.each([true, false])("returns safe diagnostics, never raw provider details (known=%s)", async known => {
    vi.stubEnv("SFTP_PREVIEW_URL", "https://preview.example.com/preview"); vi.stubEnv("SFTP_PREVIEW_SECRET", "fixture-service-secret");
    mocks.admin.from.mockImplementation((table: string) => {
      if (table === "feed_source_secrets") return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { credential: "fixture-password" } }) }) }) };
      if (table === "audit_events") return { insert: () => ({ select: () => ({ single: async () => ({ data: { id: "audit-fixture" }, error: null }) }) }) };
      throw new Error("Unexpected database operation");
    });
    mocks.fetch.mockRejectedValue(known ? new SftpPreviewError("The SFTP testing service is busy. Try again shortly.") : new Error("private-provider-fixture"));
    const result = await invoke({ data, context: context(true) });
    expect(result.ok).toBe(false);
    expect(result.error).not.toContain("private-provider-fixture");
    expect(result.error).toContain(known ? "busy" : "No inventory was changed");
    expect(mocks.admin.from.mock.calls.map(call => call[0])).not.toContain("vehicles");
  });
});