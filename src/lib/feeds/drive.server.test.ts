// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { readDriveCsv } from "./drive.server";
import { driveSetupSchema } from "./drive";

const setup = driveSetupSchema.parse({ dealershipId: "18e41ad9-fe06-407b-9533-d02c7c1830b9", provider: "DealerSync", folderId: "authorized_folder_123", providerDealerId: "HiLineMotors", consent: true, fullSnapshotConfirmed: true });
const text = "DealerID,VIN\nHiLineMotors,1HGCM82633A004352";
const file = { id: "verified_csv_123", name: setup.fileName, parents: [setup.folderId], mimeType: "text/csv", modifiedTime: "2026-11-12T01:16:00Z", size: String(new TextEncoder().encode(text).byteLength), version: "42", md5Checksum: "sample-checksum" };
function credentials() { vi.stubEnv("GOOGLE_DRIVE_API_KEY", "test-only-connection"); vi.stubEnv("LOVABLE_API_KEY", "test-only-gateway"); }
afterEach(() => vi.unstubAllEnvs());
describe("bounded Drive transport (mocked, no live provider calls)", () => {
  it("refuses any network access without linked credentials", async () => {
    vi.stubEnv("GOOGLE_DRIVE_API_KEY", ""); vi.stubEnv("LOVABLE_API_KEY", "");
    const fetcher = vi.fn(); await expect(readDriveCsv(setup, fetcher)).rejects.toThrow("not connected"); expect(fetcher).not.toHaveBeenCalled();
  });
  it("reads exact gateway endpoints and verifies file metadata after bytes", async () => {
    credentials();
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ files: [file] })).mockResolvedValueOnce(new Response(text)).mockResolvedValueOnce(Response.json(file));
    const result = await readDriveCsv(setup, fetcher);
    expect(result.text).toBe(text); expect(result.version).toBe("42"); expect(fetcher).toHaveBeenCalledTimes(3);
    for (const [url, options] of fetcher.mock.calls) { expect(String(url).startsWith("https://connector-gateway.lovable.dev/google_drive/drive/v3/files")).toBe(true); expect(options.redirect).toBe("error"); }
    expect(new URL(fetcher.mock.calls[0]?.[0]).searchParams.get("q")).toContain("'authorized_folder_123' in parents");
  });
  it("rejects concurrent replacement instead of reviewing mixed file versions", async () => {
    credentials(); const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ files: [file] })).mockResolvedValueOnce(new Response(text)).mockResolvedValueOnce(Response.json({ ...file, version: "43" }));
    await expect(readDriveCsv(setup, fetcher)).rejects.toThrow("changed while downloading");
  });
  it("rejects incomplete byte delivery even when metadata is unchanged", async () => {
    credentials(); const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ files: [file] })).mockResolvedValueOnce(new Response("partial")).mockResolvedValueOnce(Response.json(file));
    await expect(readDriveCsv(setup, fetcher)).rejects.toThrow("changed while downloading");
  });
  it("rejects paged ambiguous listing before downloading", async () => {
    credentials(); const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ files: [file], nextPageToken: "more" }));
    await expect(readDriveCsv(setup, fetcher)).rejects.toThrow("Too many"); expect(fetcher).toHaveBeenCalledTimes(1);
  });
});