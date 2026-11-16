/** Registration → Platform provisioning protocol (v1). Pure; WebCrypto works on Workers and Node. */
import { z } from "zod";
import { hmacHex, safeEqual } from "@/lib/renquest/protocol";

export const PROVISIONING_PATH = "/api/public/provisioning/registration";
export const MAX_SKEW_SECONDS = 300;
export const MAX_BODY_BYTES = 16 * 1024;
export const SECRET_ENV = "DIQ_PROVISIONING_SECRET";
export const SOURCE_SYSTEM = "dealeriq-marketing";
const enc = new TextEncoder();

export async function sha256Hex(raw: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(raw)));
  return Array.from(d, (x) => x.toString(16).padStart(2, "0")).join("");
}

/** Canonical bytes: "v1\n<ts>\n<nonce>\nPOST\n<path>\n<sha256-hex(body)>" (UTF-8). */
export async function canonical(ts: string, nonce: string, path: string, rawBody: string): Promise<string> {
  return `v1\n${ts}\n${nonce}\nPOST\n${path}\n${await sha256Hex(rawBody)}`;
}

export async function signProvisioning(secret: string, rawBody: string, nowSeconds: number, nonce: string, path = PROVISIONING_PATH) {
  const ts = String(Math.floor(nowSeconds));
  return { "content-type": "application/json", "x-diq-timestamp": ts, "x-diq-nonce": nonce, "x-diq-signature": `v1=${await hmacHex(secret, await canonical(ts, nonce, path, rawBody))}` };
}

export type Verify = { ok: true } | { ok: false; error: "missing_signature" | "malformed_signature" | "expired" | "bad_signature" | "replay" };

export async function verifyProvisioning(h: Headers, rawBody: string, secret: string, claimNonce: (n: string) => Promise<boolean>, nowSeconds: number, path = PROVISIONING_PATH): Promise<Verify> {
  const ts = h.get("x-diq-timestamp"), nonce = h.get("x-diq-nonce"), sig = h.get("x-diq-signature");
  if (!ts || !nonce || !sig) return { ok: false, error: "missing_signature" };
  if (!/^\d{10}$/.test(ts) || !/^[0-9a-f]{32}$/.test(nonce) || !/^v1=[0-9a-f]{64}$/.test(sig)) return { ok: false, error: "malformed_signature" };
  if (Math.abs(nowSeconds - Number(ts)) > MAX_SKEW_SECONDS) return { ok: false, error: "expired" };
  if (!safeEqual(`v1=${await hmacHex(secret, await canonical(ts, nonce, path, rawBody))}`, sig)) return { ok: false, error: "bad_signature" };
  if (!(await claimNonce(nonce))) return { ok: false, error: "replay" };
  return { ok: true };
}

const opt = (max: number) => z.string().trim().max(max).optional();
export const TIMEZONES = ["America/New_York", "America/Chicago", "America/Denver", "America/Phoenix", "America/Los_Angeles", "America/Anchorage", "Pacific/Honolulu"] as const;
export const requestSchema = z.object({
  version: z.literal(1),
  source_agreement_id: z.string().regex(/^[A-Za-z0-9_.:-]{1,128}$/),
  owner: z.object({ email: z.string().trim().toLowerCase().email().max(320), name: opt(120) }),
  dealership: z.object({
    name: z.string().trim().min(2).max(120),
    dealer_type: z.enum(["independent", "franchise", "group_store"]).optional(),
    phone: z.string().trim().regex(/^[0-9+()\-. ]{0,30}$/).optional(),
    website: z.string().trim().max(200).regex(/^https:\/\/\S+$/).optional(),
    timezone: z.enum(TIMEZONES).optional(),
    location: z.object({ name: opt(80), address: opt(160), city: opt(80), state: z.string().trim().regex(/^[A-Za-z]{2}$/).transform((s) => s.toUpperCase()).optional(), postal: z.string().trim().regex(/^[0-9A-Za-z -]{0,10}$/).optional() }).strict().optional(),
  }).strict(),
}).strict();
export type ProvisioningRequest = z.infer<typeof requestSchema>;

export type ProvisionResult = { provisioning_id: string; status: "provisioned" | "review_required" | "mapped" | "dismissed"; replay: boolean; dealership_id: string | null; claim_token: string | null; claim_expires_at: string | null; owner_claimed: boolean };

/** Owner claim link: invite page → sign in/verify → accept → owner dashboard. */
export const claimUrl = (origin: string, token: string | null) => (token ? `${origin}/invite/${token}` : null);
