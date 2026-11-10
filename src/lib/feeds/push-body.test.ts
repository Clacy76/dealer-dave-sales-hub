// @vitest-environment node
import { describe, expect, it } from "vitest";
import { MAX_PUSH_BYTES, pushHeaderProblem, readPushBody } from "./push-body";
import { webhookSignature, verifyWebhook } from "./security";
import { LIVE_FEED_INGESTION_ENABLED, requireReleaseGate } from "../release-gates";

const now = 1_800_000_000;
function headers() { return new Headers({ "x-dealeriq-timestamp": String(now), "x-dealeriq-signature": "a".repeat(64), "x-dealeriq-delivery": "daily-0001" }); }
function streamRequest(bytes: Uint8Array, declared?: string) {
  return new Request("https://receiver.example/", { method: "POST", headers: declared ? { "content-length": declared } : {}, body: new ReadableStream({ start(c) { c.enqueue(bytes); c.close(); } }), duplex: "half" } as RequestInit);
}
describe("disabled vendor push transport", () => {
  it("keeps live feed activation locked regardless of credentials", () => {
    expect(LIVE_FEED_INGESTION_ENABLED).toBe(false);
    expect(() => requireReleaseGate(LIVE_FEED_INGESTION_ENABLED, "push")).toThrow("paused");
  });
  it("accepts only signed, fresh delivery metadata", () => { expect(pushHeaderProblem(headers(), now)).toBeNull(); });
  it("rejects timestamps older than five minutes", () => { expect(pushHeaderProblem(headers(), now + 301)).toBe("Invalid or expired timestamp"); });
  it("rejects malformed signature before reading a file", () => { const h = headers(); h.set("x-dealeriq-signature", "not-signed"); expect(pushHeaderProblem(h, now)).toBe("Invalid signature header"); });
  it("rejects missing delivery identity", () => { const h = headers(); h.delete("x-dealeriq-delivery"); expect(pushHeaderProblem(h, now)).toBe("Invalid delivery id"); });
  it("uses a 15 MiB incoming byte ceiling", () => { expect(MAX_PUSH_BYTES).toBe(15 * 1024 * 1024); });
  it("rejects a chunked multibyte body by bytes, not characters", async () => { await expect(readPushBody(streamRequest(new TextEncoder().encode("ééé")), 5)).rejects.toThrow("Payload too large"); });
  it("does not trust a smaller declared length", async () => { await expect(readPushBody(streamRequest(new Uint8Array(6), "1"), 5)).rejects.toThrow("Payload too large"); });
  it("rejects an oversized declared body before opening the stream", async () => { await expect(readPushBody(streamRequest(new Uint8Array(1), "6"), 5)).rejects.toThrow("Payload too large"); });
  it("rejects empty delivery", async () => { await expect(readPushBody(streamRequest(new Uint8Array()))).rejects.toThrow("Empty feed"); });
  it("rejects malformed UTF-8 instead of changing signed bytes", async () => { await expect(readPushBody(streamRequest(new Uint8Array([0xc3, 0x28])))).rejects.toThrow(); });
  it("preserves BOM and raw UTF-8 text for signature verification", async () => {
    const raw = "\ufeffVIN,Model\r\n1HGCM82633A004352,Coupé\r\n";
    const body = await readPushBody(streamRequest(new TextEncoder().encode(raw)));
    expect(body).toBe(raw);
    const signature = await webhookSignature("test-only", String(now), raw);
    expect(await verifyWebhook("test-only", { timestamp: String(now), signature, delivery: "daily-0001" }, body, now)).toBeNull();
  });
  it("rejects compressed delivery", async () => {
    const request = new Request("https://receiver.example", { method: "POST", body: "CSV", headers: { "content-encoding": "gzip" } });
    await expect(readPushBody(request)).rejects.toThrow("Compressed uploads");
  });
  it("cancels a stalled upload at the deadline", async () => {
    let cancelled = false;
    const request = new Request("https://receiver.example", { method: "POST", body: new ReadableStream({ cancel() { cancelled = true; } }), duplex: "half" } as RequestInit);
    await expect(readPushBody(request, 100, 10)).rejects.toThrow("timed out");
    expect(cancelled).toBe(true);
  });
});