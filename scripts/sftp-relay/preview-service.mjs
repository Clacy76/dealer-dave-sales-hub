#!/usr/bin/env node
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import SftpClient from "ssh2-sftp-client";
import { fetchPreview, sameSignature, signature } from "./preview.mjs";

const secret = process.env.SFTP_PREVIEW_SECRET;
if (!secret) throw new Error("SFTP_PREVIEW_SECRET must be set");
const config = JSON.parse(await readFile(process.env.SFTP_PREVIEW_POLICY || new URL("./preview-policy.json", import.meta.url), "utf8"));
if (!Array.isArray(config.sources)) throw new Error("Preview policy needs sources[]");
const seen = new Map();
let active = 0;
const reply = (res, status, body) => { res.writeHead(status, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }); res.end(body); };
const server = createServer(async (req, res) => {
  if (req.method !== "POST" || req.url !== "/preview") return reply(res, 404, "Not found");
  try {
    let raw = ""; let bytes = 0;
    for await (const chunk of req) { bytes += chunk.length; if (bytes > 16000) return reply(res, 413, "Request too large"); raw += chunk.toString("utf8"); }
    const timestamp = req.headers["x-sftp-timestamp"];
    const nonce = req.headers["x-sftp-request"];
    const now = Date.now();
    for (const [id, expiry] of seen) if (expiry < now) seen.delete(id);
    if (typeof timestamp !== "string" || !/^\d{10}$/.test(timestamp) || Math.abs(now / 1000 - Number(timestamp)) > 60 || typeof nonce !== "string" || !/^[a-f0-9-]{36}$/.test(nonce) || seen.has(nonce)
      || !sameSignature(req.headers["x-sftp-signature"], signature(secret, "request", `${timestamp}.${nonce}`, raw))) return reply(res, 401, "Preview authentication failed");
    if (active >= 2 || seen.size >= 10000) return reply(res, 429, "SFTP preview is busy; try again shortly");
    seen.set(nonce, now + 120000); active++;
    try {
      const request = JSON.parse(raw);
      const result = await fetchPreview(request, config.sources, () => new SftpClient());
      const meta = JSON.stringify({ sourceId: request.sourceId, dealershipId: request.dealershipId, fileName: result.fileName, bytes: result.bytes, modifiedAt: result.modifiedAt });
      res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-sftp-meta": encodeURIComponent(meta),
        "x-sftp-signature": signature(secret, "response", `${nonce}.${meta}`, result.text) });
      res.end(result.text);
    } finally { active--; }
  } catch (error) {
    // Never return library errors: they may contain connection details or credentials.
    const known = ["SFTP source or server host key has not been approved", "Saved SFTP settings do not match the approved source policy", "SFTP destination addresses have not been approved", "SFTP destination address is not approved or is not public", "A saved SFTP password is required", "No matching inventory file was found in the saved folder", "Inventory preview file must be between 1 byte and 15 MB", "Inventory file is still changing; try again after the upload finishes", "Inventory file changed during the download; try again"];
    reply(res, 422, known.includes(error.message) ? error.message : "SFTP connection or download failed; check login, server host key, folder access and UTF-8 file format");
  }
});
server.requestTimeout = 45000;
server.headersTimeout = 10000;
// Loopback for reverse-proxy hosts (Cloudways). Render/public PaaS must bind 0.0.0.0.
const bind = process.env.SFTP_PREVIEW_BIND || (process.env.RENDER || process.env.PORT ? "0.0.0.0" : "127.0.0.1");
const port = Number(process.env.PORT || 8091);
server.listen(port, bind, () => {
  console.log(`SFTP preview listening on ${bind}:${port}`);
});