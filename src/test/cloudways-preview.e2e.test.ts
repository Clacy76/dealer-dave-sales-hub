import { describe, expect, it } from "vitest";
import { fetchSftpPreview, SftpPreviewError } from "@/lib/feeds/sftp-preview.server";

// Runs only when a local PHP copy of scripts/cloudways-preview is listening (PHP_PREVIEW=http://127.0.0.1:port).
const base = process.env["PHP_PREVIEW"];
const secret = "fixture-shared-secret-0123456789abcdef0123456789";
const source = { id: "fc8dec3f-9d03-4196-a0f1-33054ddd39e2", dealership_id: "4c8a6404-3f68-4a3e-a0c7-34c61903c781", sftp_config: { host: "159.65.248.5", port: 22, username: "dealeriq", remote_dir: "/public_html/vauto", file_pattern: "*.csv", match_keyword: "" } };
const seen: { url: string; init: RequestInit }[] = [];
const network = ((url: URL, init: RequestInit) => { seen.push({ url: String(url), init }); return fetch(`${base}${url.pathname}`, init); }) as unknown as typeof fetch;
const config = { url: "https://files.example.com/dealeriq/preview.php", secret, local: true };

describe.skipIf(!base)("Cloudways PHP file preview speaks the app's signed protocol", () => {
  it("returns the newest matching file, verified, without a password in the request", async () => {
    const file = await fetchSftpPreview(source, "must-not-be-sent", config, network);
    expect(file.fileName).toBe("new.csv"); expect(file.text).toContain("Año"); expect(file.bytes).toBe(Buffer.byteLength(file.text));
    expect(String(seen.at(-1)?.init.body)).not.toContain("must-not-be-sent");
  }, 20000);
  it("refuses another dealership, a changed folder and a wrong secret", async () => {
    await expect(fetchSftpPreview({ ...source, dealership_id: source.id }, "", config, network)).rejects.toThrow(/approval/);
    await expect(fetchSftpPreview({ ...source, sftp_config: { ...source.sftp_config, remote_dir: "/public_html" } }, "", config, network)).rejects.toThrow(/differs/);
    await expect(fetchSftpPreview(source, "", { ...config, secret: "wrong-secret-wrong-secret-wrong-secret" }, network)).rejects.toThrow(/authentication failed/);
    await expect(fetchSftpPreview({ ...source, sftp_config: { ...source.sftp_config, file_pattern: "*.xml" } }, "", config, network)).rejects.toBeInstanceOf(SftpPreviewError);
  }, 20000);
  it("refuses a replayed signed request and plain GETs", async () => {
    await fetchSftpPreview(source, "", config, network);
    const last = seen.at(-1)!;
    expect((await fetch(`${base}/dealeriq/preview.php`, last.init)).status).toBe(401);
    expect((await fetch(`${base}/dealeriq/preview.php`)).status).toBe(404);
  }, 20000);
});
