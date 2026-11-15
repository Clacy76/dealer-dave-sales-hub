/**
 * Cloudways photo bridge protocol (pure, runtime-neutral).
 * The bridge holds an Ed25519 private key on Cloudways; DealerIQ stores only the public key.
 * No shared password or signing secret ever leaves Cloudways.
 */
export const BRIDGE_PROTOCOL = "DIQ-BRIDGE-1";
export const BRIDGE_SKEW_SECONDS = 300;
export const BRIDGE_OPS = ["ping", "source", "daily", "claim", "bytes", "fail"] as const;
export type BridgeOp = (typeof BRIDGE_OPS)[number];
export const BRIDGE_SANITIZER = "php-gd-rgb-jpeg-v1";

/** Bridge may serve covers/galleries only for jobs the database already accepted (owner-passed canary, typed approval). */
export const PHOTO_CANARY_INTAKE_ENABLED = true;
export const PHOTO_BULK_INTAKE_ENABLED = true;
export const GALLERY_VEHICLES_PER_JOB = 10;
export const bridgePhaseAllowed = (phase: string) => phase === "canary" ? PHOTO_CANARY_INTAKE_ENABLED : (phase === "covers" || phase === "galleries") && PHOTO_BULK_INTAKE_ENABLED;

export type BridgeHeaders = { keyId: string; timestamp: number; nonce: string; signature: Uint8Array };

export function bridgeCanonical(method: string, path: string, timestamp: number, nonce: string, bodySha256: string, extra = "") {
  return [BRIDGE_PROTOCOL, method.toUpperCase(), path, String(timestamp), nonce, bodySha256, extra].join("\n");
}

export function base64ToBytes(value: string) {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value) || value.length % 4 !== 0) throw new Error("Invalid base64");
  const bin = atob(value);
  return Uint8Array.from(bin, c => c.charCodeAt(0));
}

export function parseBridgeHeaders(headers: Headers, nowSeconds = Math.floor(Date.now() / 1000)): BridgeHeaders {
  const keyId = headers.get("x-dealeriq-key") ?? "";
  const ts = headers.get("x-dealeriq-timestamp") ?? "";
  const nonce = headers.get("x-dealeriq-nonce") ?? "";
  const sig = headers.get("x-dealeriq-signature") ?? "";
  if (!/^[a-f0-9]{16}$/.test(keyId) || !/^\d{10}$/.test(ts) || !/^[A-Za-z0-9_-]{16,64}$/.test(nonce) || sig.length !== 88) throw new Error("Bridge signature headers required");
  const timestamp = Number(ts);
  if (Math.abs(nowSeconds - timestamp) > BRIDGE_SKEW_SECONDS) throw new Error("Bridge request expired");
  const signature = base64ToBytes(sig);
  if (signature.length !== 64) throw new Error("Invalid bridge signature");
  return { keyId, timestamp, nonce, signature };
}

export async function sha256Hex(bytes: Uint8Array) {
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes).buffer);
  return Array.from(new Uint8Array(digest)).map(v => v.toString(16).padStart(2, "0")).join("");
}

export async function bridgeKeyId(publicKeyB64: string) {
  const raw = base64ToBytes(publicKeyB64);
  if (raw.length !== 32) throw new Error("Invalid public key");
  return (await sha256Hex(raw)).slice(0, 16);
}

export async function verifyBridgeSignature(publicKeyB64: string, signature: Uint8Array, message: string) {
  const raw = base64ToBytes(publicKeyB64);
  if (raw.length !== 32 || signature.length !== 64) return false;
  const key = await crypto.subtle.importKey("raw", raw, { name: "Ed25519" }, false, ["verify"]);
  return crypto.subtle.verify({ name: "Ed25519" }, key, new Uint8Array(signature), new TextEncoder().encode(message));
}

type ProvenItem = { vehicleId: string; vin: string; stock: string; sourceHash: string; ordinal: number };
/** Three distinct VIN+stock-proven vehicles, first (cover) photo only, in feed order. */
export function selectCanaryItems(items: ProvenItem[]) {
  const picked: ProvenItem[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (item.ordinal !== 0 || seen.has(item.vehicleId) || !/^[a-f0-9]{64}$/.test(item.sourceHash)) continue;
    seen.add(item.vehicleId);
    picked.push(item);
    if (picked.length === 3) break;
  }
  if (picked.length !== 3) throw new Error("Three VIN-matched vehicles with photos are required");
  return picked.map(i => ({ vehicleId: i.vehicleId, sourceHash: i.sourceHash, ordinal: 0 }));
}

type PhaseItem = { vehicleId: string; sourceHash: string; ordinal: number };
/** Covers: ordinal 0 for each available, VIN+stock-proven vehicle. Already-stored photos are skipped by the database. */
export function buildCoverItems(items: ProvenItem[], available: ReadonlySet<string>): PhaseItem[] {
  const seen = new Set<string>(); const out: PhaseItem[] = [];
  for (const i of items) if (i.ordinal === 0 && available.has(i.vehicleId) && !seen.has(i.vehicleId) && /^[a-f0-9]{64}$/.test(i.sourceHash)) { seen.add(i.vehicleId); out.push({ vehicleId: i.vehicleId, sourceHash: i.sourceHash, ordinal: 0 }); }
  return out;
}
/** Galleries: ordinals 1..99, grouped into bounded per-vehicle batches so each job stays small and independently retryable. */
export function buildGalleryBatches(items: ProvenItem[], available: ReadonlySet<string>, perJob = GALLERY_VEHICLES_PER_JOB): PhaseItem[][] {
  const byVehicle = new Map<string, PhaseItem[]>();
  for (const i of items) {
    if (i.ordinal < 1 || i.ordinal > 99 || !available.has(i.vehicleId) || !/^[a-f0-9]{64}$/.test(i.sourceHash)) continue;
    const list = byVehicle.get(i.vehicleId) ?? []; list.push({ vehicleId: i.vehicleId, sourceHash: i.sourceHash, ordinal: i.ordinal }); byVehicle.set(i.vehicleId, list);
  }
  const vehicles = [...byVehicle.keys()].sort();
  const batches: PhaseItem[][] = [];
  for (let k = 0; k < vehicles.length; k += perJob) batches.push(vehicles.slice(k, k + perJob).flatMap(v => byVehicle.get(v)!.sort((a, b) => a.ordinal - b.ordinal)));
  return batches;
}
