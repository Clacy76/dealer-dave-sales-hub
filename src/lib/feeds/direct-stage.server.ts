import { z } from "zod";
import { readPushBody, pushHeaderProblem } from "./push-body";
import { verifyWebhook } from "./security";

const uuid = z.string().uuid();
export const DIRECT_QUARANTINE_BUCKET = "feed-quarantine";
export type StagedReceipt = {
  sourceId: string; dealershipId: string; deliveryId: string;
  contentSha256: string; bytes: number; receivedAt: string; objectPath: string;
};

/** Unwired acceptance boundary. Persistence adapter MUST atomically reserve source/delivery
 * and source/content hash, store immutable private bytes, then finalize a durable receipt.
 * It must reject same delivery/different bytes and recover abandoned reservations.
 * No production adapter or inventory writes are implemented here.
 */
export async function prepareDirectReceipt(
  request: Request,
  source: { id: string; dealershipId: string; activeCredential: boolean },
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
  format: "csv" | "xml" = "csv",
): Promise<{ receipt: StagedReceipt; bytes: Uint8Array; text: string }> {
  uuid.parse(source.id); uuid.parse(source.dealershipId);
  if (!source.activeCredential) throw new Error("Source credential is revoked or unavailable");
  const problem = pushHeaderProblem(request.headers, nowSeconds);
  if (problem) throw new Error(problem);
  const contentType = request.headers.get("content-type") ?? "";
  const validContentType = format === "csv"
    ? /^text\/csv(?:\s*;\s*charset=utf-8)?$/i.test(contentType)
    : /^(?:application|text)\/xml(?:\s*;\s*charset=utf-8)?$/i.test(contentType);
  if (!validContentType) throw new Error(`Raw UTF-8 ${format === "csv" ? "text/csv" : "application/xml"} required`);
  const text = await readPushBody(request);
  const deliveryId = request.headers.get("x-dealeriq-delivery");
  if (!deliveryId) throw new Error("Missing delivery id");
  const authProblem = await verifyWebhook(secret, {
    timestamp: request.headers.get("x-dealeriq-timestamp"),
    signature: request.headers.get("x-dealeriq-signature"), delivery: deliveryId,
  }, text, nowSeconds);
  if (authProblem) throw new Error(authProblem);
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const contentSha256 = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
  return { text, bytes, receipt: {
    sourceId: source.id, dealershipId: source.dealershipId, deliveryId,
    contentSha256, bytes: bytes.byteLength, receivedAt: new Date(nowSeconds * 1000).toISOString(),
    objectPath: `${source.dealershipId}/${source.id}/${deliveryId}/${contentSha256}.${format}`,
  } };
}