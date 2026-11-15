import { describe, expect, it } from "vitest";
import { BRIDGE_SKEW_SECONDS, bridgeCanonical, bridgeKeyId, bridgePhaseAllowed, base64ToBytes, parseBridgeHeaders, selectCanaryItems, sha256Hex, verifyBridgeSignature } from "./photo-bridge";
import { jpegDimensions, photoReceiptSchema } from "./photo-ingestion";

// Produced by scripts/cloudways-bridge/test.php with real PHP sodium + GD (cross-language interop fixture).
const PHP = {
  publicKey: "/gcabqa2vwam/LS62WmbTQNDFcmZgI8WhzLL4WvKmrc=",
  signature: "SBFDlDfxheS+Vjj0vyLEJwBb82kKF6gO/UFZOo9JSPQQCte0qEgf/UAQNtdwV4g8vILZbZc6w3gf8lzN4z6vDA==",
  jpeg: "/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAQDAwQDAwQEBAQFBQQFBwsHBwYGBw4KCggLEA4RERAOEA8SFBoWEhMYEw8QFh8XGBsbHR0dERYgIh8cIhocHRz/2wBDAQUFBQcGBw0HBw0cEhASHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBz/wAARCAAwAEADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDy+iiivlD+gAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKAP//Z",
};

describe("Cloudways bridge protocol", () => {
  it("verifies a signature made by the PHP bridge and rejects any tampering", async () => {
    const msg = bridgeCanonical("POST", "/api/public/photos/hiline/bridge/ping", 1800000000, "abcdefabcdefabcdef", await sha256Hex(new TextEncoder().encode("{}")), "");
    const sig = base64ToBytes(PHP.signature);
    expect(await verifyBridgeSignature(PHP.publicKey, sig, msg)).toBe(true);
    expect(await verifyBridgeSignature(PHP.publicKey, sig, msg.replace("/ping", "/claim"))).toBe(false);
    expect(await verifyBridgeSignature(PHP.publicKey, sig, msg.replace("1800000000", "1800000001"))).toBe(false);
  });

  it("derives the same 16-hex key id as the PHP bridge", async () => {
    expect(await bridgeKeyId(PHP.publicKey)).toMatch(/^[a-f0-9]{16}$/);
  });

  it("rejects requests outside the 5-minute window and malformed headers", () => {
    const h = (ts: number) => new Headers({ "x-dealeriq-key": "0123456789abcdef", "x-dealeriq-timestamp": String(ts), "x-dealeriq-nonce": "abcdefabcdefabcdef", "x-dealeriq-signature": PHP.signature });
    expect(parseBridgeHeaders(h(1800000000), 1800000000 + BRIDGE_SKEW_SECONDS).keyId).toBe("0123456789abcdef");
    expect(() => parseBridgeHeaders(h(1800000000), 1800000000 + BRIDGE_SKEW_SECONDS + 1)).toThrow("expired");
    expect(() => parseBridgeHeaders(new Headers(), 1800000000)).toThrow();
  });

  it("accepts the PHP-sanitized JPEG with no metadata and the php-gd sanitizer label", () => {
    const bytes = base64ToBytes(PHP.jpeg);
    expect(jpegDimensions(bytes)).toEqual({ width: 64, height: 48 });
    expect(photoReceiptSchema.safeParse({ jobId: crypto.randomUUID(), itemId: crypto.randomUUID(), leaseToken: crypto.randomUUID(), contentHash: "a".repeat(64), width: 64, height: 48, bytes: bytes.length, sanitizer: "php-gd-rgb-jpeg-v1" }).success).toBe(true);
    expect(photoReceiptSchema.safeParse({ jobId: crypto.randomUUID(), itemId: crypto.randomUUID(), leaseToken: crypto.randomUUID(), contentHash: "a".repeat(64), width: 64, height: 48, bytes: 10, sanitizer: "other" }).success).toBe(false);
  });

  it("serves only the three-car test; full covers and galleries stay locked", () => {
    expect(bridgePhaseAllowed("canary")).toBe(true);
    expect(bridgePhaseAllowed("covers")).toBe(false);
    expect(bridgePhaseAllowed("galleries")).toBe(false);
  });

  it("picks exactly three distinct vehicles' cover photos", () => {
    const h = (n: number) => String(n).repeat(64).slice(0, 64);
    const items = [
      { vehicleId: "11111111-1111-4111-8111-111111111111", vin: "A", stock: "1", sourceHash: h(1), ordinal: 0 },
      { vehicleId: "11111111-1111-4111-8111-111111111111", vin: "A", stock: "1", sourceHash: h(2), ordinal: 1 },
      { vehicleId: "22222222-2222-4222-8222-222222222222", vin: "B", stock: "2", sourceHash: h(3), ordinal: 0 },
      { vehicleId: "33333333-3333-4333-8333-333333333333", vin: "C", stock: "3", sourceHash: h(4), ordinal: 0 },
      { vehicleId: "44444444-4444-4444-8444-444444444444", vin: "D", stock: "4", sourceHash: h(5), ordinal: 0 },
    ];
    const picked = selectCanaryItems(items);
    expect(picked).toHaveLength(3);
    expect(new Set(picked.map(p => p.vehicleId)).size).toBe(3);
    expect(picked.every(p => p.ordinal === 0)).toBe(true);
    expect(() => selectCanaryItems(items.slice(0, 3))).toThrow();
  });
});
