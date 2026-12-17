import { z } from "zod";
import { safeFeedUrl, constantTimeEqual, webhookSignature } from "./security";
import { sftpConfigSchema } from "./sftp";

const MAX_BYTES = 15 * 1024 * 1024;
const metadata = z.object({ sourceId: z.string().uuid(), dealershipId: z.string().uuid(), fileName: z.string().min(1).max(512), bytes: z.number().int().positive().max(MAX_BYTES), modifiedAt: z.number().nonnegative() });

// Only these locally authored messages may reach the browser. Never relay SSH errors.
export class SftpPreviewError extends Error {}
const serviceErrors: Record<string, string> = {
  "SFTP source or server host key has not been approved": "This dealership's SFTP source and server host key need approval on the testing service before connecting.",
  "Saved SFTP settings do not match the approved source policy": "Your saved connection differs from the testing service's approved settings. Ask its administrator to review the host, login, folder and filename rules.",
  "SFTP destination addresses have not been approved": "The testing service needs approved destination addresses for this SFTP server.",
  "SFTP destination address is not approved or is not public": "The SFTP server address does not match the testing service's approved public addresses. No connection was opened.",
  "No matching inventory file was found in the saved folder": "Connected, but no inventory file matched the saved folder, filename pattern and keyword. Check those settings and save before retrying.",
  "Inventory preview file must be between 1 byte and 15 MB": "The matching file is empty or exceeds the 15 MB preview limit.",
  "Inventory file is still changing; try again after the upload finishes": "The file is still uploading. Try again after the upload finishes.",
  "Inventory file changed during the download; try again": "The file changed while being fetched. Try again after the upload finishes.",
};

export async function fetchSftpPreview(source: { id: string; dealership_id: string; sftp_config: unknown }, password: string, config: { url?: string | undefined; secret?: string | undefined; local?: boolean }, network: typeof fetch = fetch) {
  const url = config.url ? safeFeedUrl(config.url) : null;
  if (!url || !/\/preview(\.php)?$/.test(url.pathname) || url.search || url.hash || !config.secret) throw new SftpPreviewError("SFTP connection service is not configured. Deploy the Cloudways HTTPS /preview bridge and set SFTP_PREVIEW_URL / SFTP_PREVIEW_SECRET before testing.");
  const cfg = sftpConfigSchema.parse(source.sftp_config);
  const nonce = crypto.randomUUID(); const timestamp = String(Math.floor(Date.now() / 1000));
  const body = JSON.stringify({ sourceId: source.id, dealershipId: source.dealership_id, host: cfg.host, port: cfg.port, username: cfg.username, remoteDir: cfg.remote_dir, filePattern: cfg.file_pattern, matchKeyword: cfg.match_keyword,
    // A same-server file endpoint reads its own folder, so the saved password never leaves the app.
    ...(config.local ? {} : { password }) });
  let response: Response;
  try {
    response = await network(url, { method: "POST", redirect: "manual", signal: AbortSignal.timeout(40000), headers: {
      "content-type": "application/json", "x-sftp-request": nonce, "x-sftp-timestamp": timestamp,
      "x-sftp-signature": await webhookSignature(config.secret, `request.${timestamp}.${nonce}`, body),
    }, body });
  } catch { throw new SftpPreviewError("SFTP connection service could not be reached. Check its hosting and try again."); }
  if (!response.ok) {
    if (response.status === 401) throw new SftpPreviewError("SFTP connection service authentication failed. Ask the platform owner to check its connection.");
    if (response.status === 429) throw new SftpPreviewError("The SFTP testing service is busy. Try again shortly.");
    // Read at most 512 bytes; an untrusted service must not return arbitrary details.
    let message = "";
    const reader = response.body?.getReader();
    if (reader) {
      try {
        let bytes = 0;
        const decoder = new TextDecoder();
        while (true) {
          const chunk = await reader.read();
          if (chunk.done) break;
          bytes += chunk.value.byteLength;
          if (bytes > 512) { message = ""; break; }
          message += decoder.decode(chunk.value, { stream: true });
        }
        message += decoder.decode();
      } finally { await reader.cancel(); }
    }
    const known = response.status === 422 ? serviceErrors[message] : undefined;
    throw new SftpPreviewError(known ?? "SFTP connection or file fetch failed. Check the approved server, saved login, folder and matching filename. No inventory was changed.");
  }
  const encoded = response.headers.get("x-sftp-meta");
  if (!encoded || encoded.length > 4000) throw new Error("SFTP service returned invalid file details");
  const metaText = decodeURIComponent(encoded); const meta = metadata.parse(JSON.parse(metaText));
  if (meta.sourceId !== source.id || meta.dealershipId !== source.dealership_id) throw new Error("SFTP service returned a different dealership's file; preview rejected");
  if (!response.body) throw new Error("SFTP service returned no file");
  const reader = response.body.getReader(); const chunks: Uint8Array[] = []; let bytes = 0;
  try {
    while (true) { const chunk = await reader.read(); if (chunk.done) break; bytes += chunk.value.byteLength; if (bytes > MAX_BYTES || bytes > meta.bytes) throw new Error("SFTP preview exceeds the allowed file size"); chunks.push(chunk.value); }
  } finally { await reader.cancel(); }
  if (bytes !== meta.bytes) throw new Error("SFTP file size verification failed");
  const all = new Uint8Array(bytes); let offset = 0; for (const chunk of chunks) { all.set(chunk, offset); offset += chunk.byteLength; }
  const text = new TextDecoder("utf-8", { fatal: true }).decode(all);
  const expected = await webhookSignature(config.secret, `response.${nonce}.${metaText}`, text);
  if (!constantTimeEqual(response.headers.get("x-sftp-signature") ?? "", expected)) throw new Error("SFTP response verification failed; preview rejected");
  return { ...meta, text };
}