import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const mocks = vi.hoisted(() => ({ test: vi.fn(), secret: vi.fn(), update: vi.fn(), rpc: vi.fn(), run: vi.fn(), enabled: false, source: {} as Record<string, unknown> }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/feeds/sftp-preview.functions", () => ({ testSftpConnection: mocks.test }));
vi.mock("@/lib/feeds/feeds.functions", () => ({ saveFeedSecret: mocks.secret, runFeedNow: mocks.run }));
vi.mock("@/lib/release-gates", () => ({ get LIVE_FEED_INGESTION_ENABLED() { return mocks.enabled; } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: (...args: unknown[]) => mocks.rpc(...args), from: () => {
  const chain = { update: (value: unknown) => { mocks.update(value); return chain; }, select: () => chain, eq: () => chain, order: () => chain, limit: () => chain, maybeSingle: async () => ({ data: {
    id: "11111111-1111-4111-8111-111111111111", name: "Sherman", status: "draft", sftp_config: {}, mapping: {}, import_mode: "upsert", schedule_minutes: 1440, ...mocks.source,
  } }) }; return chain;
} } }));
import { SftpFeedSetup } from "./SftpFeedSetup";
const dealershipId = "22222222-2222-4222-8222-222222222222";
async function openTest(canApprove = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><SftpFeedSetup dealershipId={dealershipId} canApprove={canApprove} /></QueryClientProvider>);
  await screen.findByDisplayValue("Sherman");
  fireEvent.mouseDown(screen.getByRole("tab", { name: /^Test$/ }), { button: 0, ctrlKey: false });
  return screen.findByRole("button", { name: "Test connection & fetch" });
}
afterEach(() => { cleanup(); vi.clearAllMocks(); mocks.enabled = false; mocks.source = {}; });
describe("saved SFTP test button", () => {
  it("keeps manual import disabled while approval and safety locks remain", async () => {
    mocks.source = { mapping: { vin: "VIN" }, status: "active" };
    await openTest();
    expect(screen.getByRole("button", { name: "Import now" })).toBeDisabled();
    expect(screen.getByText(/Manual and daily imports are paused/)).toBeInTheDocument();
    expect(mocks.run).not.toHaveBeenCalled();
  });
  it("requires confirmation and passes only the saved source and dealership to import", async () => {
    mocks.enabled = true;
    mocks.source = { mapping: { vin: "VIN" }, status: "active" };
    mocks.run.mockResolvedValue({ ok: true, skipped: false, rows: 319, errors: 0 });
    await openTest();
    fireEvent.click(screen.getByRole("button", { name: "Import now" }));
    expect(mocks.run).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirm import" }));
    await screen.findByText(/Imported 319 valid rows/);
    expect(mocks.run).toHaveBeenCalledWith({ data: { sourceId: "11111111-1111-4111-8111-111111111111", dealershipId } });
  });
  it("does not import when the confirmation is cancelled", async () => {
    mocks.enabled = true;
    mocks.source = { mapping: { vin: "VIN" }, status: "active" };
    await openTest();
    fireEvent.click(screen.getByRole("button", { name: "Import now" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(mocks.run).not.toHaveBeenCalled();
  });
  it("requires active owner or administrator approval even when the release lock is open", async () => {
    mocks.enabled = true;
    mocks.source = { mapping: { vin: "VIN" } };
    await openTest();
    expect(screen.getByRole("button", { name: "Import now" })).toBeDisabled();
    expect(screen.getByText(/An owner or two-step-verified platform administrator must approve and activate/)).toBeInTheDocument();
  });
  it("submits a saved SFTP draft for approval without importing", async () => {
    mocks.enabled = true;
    mocks.source = { mapping: { vin: "VIN" }, status: "draft" };
    await openTest(true);
    fireEvent.click(screen.getByRole("button", { name: "Submit for approval" }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith({ status: "pending_approval" }));
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.run).not.toHaveBeenCalled();
  });
  it("lets an authorized administrator approve a pending SFTP feed", async () => {
    mocks.enabled = true;
    mocks.source = { mapping: { vin: "VIN" }, status: "pending_approval" };
    mocks.rpc.mockResolvedValue({ error: null });
    await openTest(true);
    fireEvent.click(screen.getByRole("button", { name: "Approve and activate" }));
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith("approve_feed_source", { _source_id: "11111111-1111-4111-8111-111111111111" }));
    expect(mocks.run).not.toHaveBeenCalled();
  });
  it("does not offer approval to a manager without approval authority", async () => {
    mocks.enabled = true;
    mocks.source = { mapping: { vin: "VIN" }, status: "pending_approval" };
    await openTest(false);
    expect(screen.queryByRole("button", { name: "Approve and activate" })).toBeNull();
    expect(screen.getByText("Waiting for an owner or two-step-verified platform administrator to approve.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Import now" })).toBeDisabled();
  });
  it.each(["Host URL", "Password", "Remote Directory", "File Pattern", "File Match Keyword"])("requires saving changed %s before either fetch entry point", async label => {
    await openTest();
    fireEvent.mouseDown(screen.getByRole("tab", { name: /^Connection$/ }), { button: 0, ctrlKey: false });
    if (label === "File Match Keyword") {
      fireEvent.click(screen.getByRole("radio", { name: /Newest file whose name contains/i }));
    }
    fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value: "changed-fixture" } });
    fireEvent.mouseDown(screen.getByRole("tab", { name: /^Test$/ }), { button: 0, ctrlKey: false });
    const button = await screen.findByRole("button", { name: "Test connection & fetch" });
    fireEvent.click(button);
    await screen.findByText("Save your changed connection details or password before testing. The test uses only the saved connection.");
    fireEvent.mouseDown(screen.getByRole("tab", { name: /^Mappings$/ }), { button: 0, ctrlKey: false });
    fireEvent.click(await screen.findByRole("button", { name: "Fetch & preview mapping" }));
    expect(mocks.test).not.toHaveBeenCalled();
  });
  it("fetches through the server with the saved source and selected dealership without an upload", async () => {
    mocks.test.mockResolvedValue({ ok: true, fileName: "sherman.csv", bytes: 35, modifiedAt: 1000, totalRows: 1, headers: ["VIN", "Stock"], suggested: { vin: "VIN", stock_number: "Stock" } });
    fireEvent.click(await openTest());
    await waitFor(() => expect(mocks.test).toHaveBeenCalledWith({ data: { sourceId: "11111111-1111-4111-8111-111111111111", dealershipId } }));
    await screen.findByText(/Connected. Fetched sherman.csv/);
    expect(mocks.secret).not.toHaveBeenCalled();
  });
  it("shows missing hosting without claiming it connected and allows a retry", async () => {
    mocks.test.mockResolvedValue({ ok: false, error: "SFTP connection service is not configured." });
    fireEvent.click(await openTest());
    await screen.findByText("SFTP connection service is not configured.");
    expect(screen.queryByText(/Connected. Fetched/)).toBeNull();
    expect(screen.getByRole("button", { name: "Test connection & fetch" })).toBeEnabled();
  });
  it("shows an unknown server's fingerprint and saves it only when the manager trusts it", async () => {
    mocks.test.mockResolvedValue({ ok: false, error: "The server answered. Confirm its identity once before the saved password is sent. Nothing was fetched.", hostKey: "ab".repeat(32), hostKeyLabel: "SHA256:fixture-fingerprint" });
    fireEvent.click(await openTest());
    await screen.findByText("SHA256:fixture-fingerprint");
    expect(mocks.update).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Trust this server" }));
    await screen.findByText("Server trusted. Run Test connection & fetch again.");
    expect(mocks.update).toHaveBeenCalledWith({ sftp_config: { host_key_sha256: "ab".repeat(32) } });
    expect(screen.queryByText("SHA256:fixture-fingerprint")).toBeNull();
  });
});