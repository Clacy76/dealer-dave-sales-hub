import { z } from "zod";
import { safeFeedUrl, constantTimeEqual, webhookSignature } from "./security";
import { sftpConfigSchema } from "./sftp";

const MAX_BYTES = 15 * 1024 * 1024;
const metadata = z.object({ sourceId: z.string().uuid(), dealershipId: z.string().uuid(), fileName: z.string().min(1).max(512), bytes: z.number().int().positive().max(MAX_BYTES), modifiedAt: z.number().nonnegative() });

export async function fetchSftpPreview(source: { id: string; dealership_id: string; sftp_config: unknown }, password: string, config: { url?: string | undefined; secret?: string | undefined }, network: typeof fetch = fetch) {
  const url = config.url ? safeFeedUrl(config.url) : null;
  if (!url || url.pathname !== "/preview" || url.search || url.hash || !config.secret) throw new Error("SFTP connection service is not configured. The platform owner must connect the hosted service before this test can fetch files.");
  const cfg = sftpConfigSchema.parse(source.sftp_config);
  const nonce = crypto.randomUUID(); const timestamp = String(Math.floor(Date.now() / 1000));
  const body = JSON.stringify({ sourceId: source.id, dealershipId: source.dealership_id, host: cfg.host, port: cfg.port, username: cfg.username, remoteDir: cfg.remote_dir, filePattern: cfg.file_pattern, matchKeyword: cfg.match_keyword, password });
  let response: Response;
  try {
    response = await network(url, { method: "POST", redirect: "manual", signal: AbortSignal.timeout(40000), headers: {
      "content-type": "application/json", "x-sftp-request": nonce, "x-sftp-timestamp": timestamp,
      "x-sftp-signature": await webhookSignature(config.secret, `request.${timestamp}.${nonce}`, body),
    }, body });
  } catch { throw new Error("SFTP connection service could not be reached. Check its hosting and try again."); }
  if (!response.ok) throw new Error(response.status === 401 ? "SFTP connection service authentication failed. Ask the platform owner to check its connection." : "SFTP test failed. Check the approved server, saved login, folder and matching filename; no inventory was changed.");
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