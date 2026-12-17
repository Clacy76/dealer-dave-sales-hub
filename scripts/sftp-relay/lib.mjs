import { createHmac, createHash } from "node:crypto";

export const MAX_BYTES = 15 * 1024 * 1024;

function globMatches(name, glob) {
  const text = name.toLowerCase(), pattern = (glob || "*").toLowerCase();
  let previous = new Uint8Array(text.length + 1);
  previous[0] = 1;
  for (const token of pattern) {
    const current = new Uint8Array(text.length + 1);
    if (token === "*") current[0] = previous[0];
    for (let i = 1; i <= text.length; i++) {
      current[i] = token === "*" ? ((previous[i] || current[i - 1]) ? 1 : 0)
        : ((token === "?" || token === text[i - 1]) && previous[i - 1] ? 1 : 0);
    }
    previous = current;
  }
  return previous[text.length] === 1;
}

/** Same rule as src/lib/feeds/sftp.ts: pattern + optional keyword, newest wins. */
export function pickFile(files, { filePattern = "*.csv", matchKeyword = "" }) {
  if (filePattern.length > 128 || matchKeyword.length > 128) return null;
  const kw = matchKeyword.trim().toLowerCase();
  return files.filter(f => f.type !== "d" && f.name.length <= 255 && globMatches(f.name, filePattern) && (!kw || f.name.toLowerCase().includes(kw)))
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
