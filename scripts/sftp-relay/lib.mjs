import { createHmac, createHash } from "node:crypto";

export const MAX_BYTES = 15 * 1024 * 1024;

function globToRegex(glob) {
  const esc = (glob || "*").replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".");
  return new RegExp(`^${esc}$`, "i");
}

/** Same rule as src/lib/feeds/sftp.ts: pattern + optional keyword, newest wins. */
export function pickFile(files, { filePattern = "*.csv", matchKeyword = "" }) {
  const re = globToRegex(filePattern);
  const kw = matchKeyword.trim().toLowerCase();
  return files.filter(f => f.type !== "d" && re.test(f.name) && (!kw || f.name.toLowerCase().includes(kw)))
    .sort((a, b) => b.modifyTime - a.modifyTime)[0] ?? null;
}

/** Hex HMAC-SHA256 of `${timestamp}.${body}`, matching webhookSignature on the server. */
export function sign(secret, timestamp, body) {
  return createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
}

/** Deterministic per source+content so a retry of the same bytes is deduplicated. */
export function deliveryId(sourceId, body) {
  return `sftp_${createHash("sha256").update(sourceId).update("\0").update(body).digest("hex").slice(0, 40)}`;
}

export function contentType(name) {
  return /\.xml$/i.test(name) ? "application/xml; charset=utf-8" : "text/csv; charset=utf-8";
}
