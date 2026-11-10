/** Push transport guards; no storage, network fetch or inventory writes. */
export const MAX_PUSH_BYTES = 15 * 1024 * 1024;
export const PUSH_BODY_TIMEOUT_MS = 10_000;

export function pushHeaderProblem(headers: Headers, nowSeconds = Math.floor(Date.now() / 1000)): string | null {
  const timestamp = headers.get("x-dealeriq-timestamp") ?? "";
  const signature = headers.get("x-dealeriq-signature") ?? "";
  const delivery = headers.get("x-dealeriq-delivery") ?? "";
  if (!/^\d{9,11}$/.test(timestamp) || Math.abs(nowSeconds - Number(timestamp)) > 300) return "Invalid or expired timestamp";
  if (!/^(?:sha256=)?[a-f0-9]{64}$/i.test(signature)) return "Invalid signature header";
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(delivery)) return "Invalid delivery id";
  return null;
}

/** Count actual incoming bytes before decoding; do not trust Content-Length. */
export async function readPushBody(request: Request, limit = MAX_PUSH_BYTES, timeoutMs = PUSH_BODY_TIMEOUT_MS): Promise<string> {
  const declared = request.headers.get("content-length");
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > limit)) throw new Error("Payload too large or invalid length");
  const encoding = request.headers.get("content-encoding");
  if (encoding && encoding.toLowerCase() !== "identity") throw new Error("Compressed uploads are not supported");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Empty feed");
  const chunks: Uint8Array[] = [];
  let size = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => { reject(new Error("Upload timed out")); void reader.cancel().catch(() => {}); }, timeoutMs);
  });
  try {
    while (true) {
      const { done, value } = await Promise.race([reader.read(), expired]);
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw new Error("Payload too large");
      chunks.push(value);
    }
    if (!size) throw new Error("Empty feed");
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    // Preserve a UTF-8 BOM for signing; parser may remove it later.
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch (error) {
    void reader.cancel().catch(() => {});
    throw error;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    reader.releaseLock();
  }
}