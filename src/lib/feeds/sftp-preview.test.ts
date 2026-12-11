import { describe, expect, it, vi } from "vitest";
// @ts-expect-error standalone Node service module has no TypeScript declaration
import { fetchPreview, requirePreviewPolicy, pinnedDestination, signature } from "../../../scripts/sftp-relay/preview.mjs";
import { fetchSftpPreview } from "./sftp-preview.server";

const sourceId = "11111111-1111-4111-8111-111111111111";
const dealershipId = "22222222-2222-4222-8222-222222222222";
const policy = { sourceId, dealershipId, host: "sftp.example.com", port: 22, username: "fixture", remoteDir: "/inventory", filePattern: "*.csv", matchKeyword: "sherman", allowedIps: ["8.8.8.8"], hostKeySha256: "a".repeat(64) };
const request = { ...policy, password: "fixture-password" };
const resolve = async () => [{ address: "8.8.8.8", family: 4 }];
const csv = "VIN,Stock\n1HGCM82633A004352,A1\n";
function clientFixture() {
  const stat = { size: Buffer.byteLength(csv), modifyTime: 1000 };
  return { connect: vi.fn(async () => {}), realPath: vi.fn(async (p: string) => p), list: vi.fn(async () => [
    { name: "other.csv", type: "-", size: stat.size, modifyTime: 3000 },
    { name: "sherman.csv", type: "-", ...stat },
  ]), stat: vi.fn(async () => stat), get: vi.fn(async (_p: string, sink: import("node:stream").Writable) => { sink.end(Buffer.from(csv)); }), end: vi.fn(async () => {}) };
}

describe("read-only SFTP preview service", () => {
  it("rejects another dealership even when the source ID matches", () => {
    expect(() => requirePreviewPolicy({ ...request, dealershipId: sourceId }, [policy])).toThrow(/approved/);
  });
  it("rejects a request that changes the approved remote folder", () => {
    expect(() => requirePreviewPolicy({ ...request, remoteDir: "/other" }, [policy])).toThrow(/settings/);
  });
  it("requires an independently approved host key", () => {
    expect(() => requirePreviewPolicy(request, [{ ...policy, hostKeySha256: "" }])).toThrow(/host key/);
  });
  it.each(["127.0.0.1", "169.254.169.254", "10.0.0.1", "::1", "::ffff:127.0.0.1", "9.9.9.9"])("rejects private or non-approved destination %s before connecting", async address => {
    await expect(pinnedDestination(policy, async () => [{ address, family: 4 }])).rejects.toThrow(/address/);
  });
  it("reads the matching file at the approved folder using a pinned IP without importing or posting", async () => {
    const client = clientFixture();
    const result = await fetchPreview(request, [policy], () => client, resolve, async () => {});
    expect(result).toEqual({ text: csv, fileName: "sherman.csv", bytes: Buffer.byteLength(csv), modifiedAt: 1000 });
    expect(client.get.mock.calls[0]?.[0]).toBe("/inventory/sherman.csv");
    expect(client.connect.mock.calls).toHaveLength(1);
    expect(client.end).toHaveBeenCalledOnce();
  });
  it("rejects a changing file before downloading", async () => {
    const client = clientFixture(); client.stat.mockResolvedValueOnce({ size: 999, modifyTime: 1000 });
    await expect(fetchPreview(request, [policy], () => client, resolve, async () => {})).rejects.toThrow(/changing/);
    expect(client.get).not.toHaveBeenCalled(); expect(client.end).toHaveBeenCalledOnce();
  });
  it("rejects a symlink resolving outside the folder before downloading", async () => {
    const client = clientFixture(); client.realPath.mockResolvedValueOnce("/inventory").mockResolvedValueOnce("/other/sherman.csv");
    await expect(fetchPreview(request, [policy], () => client, resolve, async () => {})).rejects.toThrow(/outside/);
    expect(client.get).not.toHaveBeenCalled();
  });
});

const source = { id: sourceId, dealership_id: dealershipId, sftp_config: { host: policy.host, port: 22, username: "fixture", remote_dir: "/inventory", file_pattern: "*.csv", match_keyword: "sherman" } };
const config = { url: "https://preview.example.com/preview", secret: "fixture-service-secret" };
function responseNetwork(change: "none" | "tenant" | "signature" = "none") {
  return vi.fn(async (_url: unknown, init?: RequestInit) => {
    const nonce = new Headers(init?.headers).get("x-sftp-request");
    const meta = JSON.stringify({ sourceId, dealershipId: change === "tenant" ? sourceId : dealershipId, fileName: "sherman.csv", bytes: Buffer.byteLength(csv), modifiedAt: 1000 });
    return new Response(csv, { headers: { "x-sftp-meta": encodeURIComponent(meta), "x-sftp-signature": change === "signature" ? "b".repeat(64) : signature(config.secret, "response", `${nonce}.${meta}`, csv) } });
  });
}
describe("app SFTP preview boundary", () => {
  it.each([
    [401, "arbitrary private text", "authentication failed"],
    [429, "arbitrary private text", "busy"],
    [422, "Saved SFTP settings do not match the approved source policy", "saved connection differs"],
    [422, "No matching inventory file was found in the saved folder", "no inventory file matched"],
    [422, "SFTP source or server host key has not been approved", "need approval"],
    [422, "private-provider-fixture", "file fetch failed"],
    [422, "x".repeat(513), "file fetch failed"],
    [500, "No matching inventory file was found in the saved folder", "file fetch failed"],
  ])("reports bounded allowlisted failure for status %s", async (status, body, expected) => {
    const network = vi.fn(async () => new Response(body, { status }));
    await expect(fetchSftpPreview(source, "fixture-password", config, network as typeof fetch)).rejects.toThrow(expected);
  });
  it("reports unreachable hosting separately from SFTP failure", async () => {
    const network = vi.fn(async () => { throw new Error("private-provider-fixture"); });
    await expect(fetchSftpPreview(source, "fixture-password", config, network as typeof fetch)).rejects.toThrow("could not be reached");
  });
  it("fails closed without service hosting and never sends a credential", async () => {
    const network = responseNetwork();
    await expect(fetchSftpPreview(source, "fixture-password", {}, network as typeof fetch)).rejects.toThrow(/not configured/);
    expect(network).not.toHaveBeenCalled();
  });
  it("accepts only a signed same-dealership response and signs the request", async () => {
    const network = responseNetwork();
    expect((await fetchSftpPreview(source, "fixture-password", config, network as typeof fetch)).text).toBe(csv);
    const init = network.mock.calls[0]?.[1];
    if (!init || typeof init.body !== "string") throw new Error("No request body");
    const headers = new Headers(init.headers);
    expect(headers.get("x-sftp-signature")).toBe(signature(config.secret, "request", `${headers.get("x-sftp-timestamp")}.${headers.get("x-sftp-request")}`, init.body));
    expect(init.redirect).toBe("manual");
  });
  it("rejects cross-dealership response metadata", async () => {
    await expect(fetchSftpPreview(source, "fixture-password", config, responseNetwork("tenant") as typeof fetch)).rejects.toThrow(/different dealership/);
  });
  it("rejects a tampered response", async () => {
    await expect(fetchSftpPreview(source, "fixture-password", config, responseNetwork("signature") as typeof fetch)).rejects.toThrow(/verification/);
  });
});