import { z } from "zod";
import { readBoundedBody } from "../stips/bounded-body";
import { HILINE_PHOTO_DEALERSHIP } from "./photo-csv";
import { PHOTO_UPLOAD_BYTES, jpegDimensions, photoReceiptSchema } from "./photo-ingestion";
import { persistSanitizedPhoto, type PhotoIntakePorts } from "./photo-ingestion.server";
import { verifyPhotoSource } from "./photo-source";
import { centralDeliveryDay, prepareDailyRows } from "./daily-sync";
import { BRIDGE_OPS, BRIDGE_SANITIZER, bridgeCanonical, bridgePhaseAllowed, parseBridgeHeaders, sha256Hex, verifyBridgeSignature, type BridgeOp } from "./photo-bridge";

export const HILINE_PHOTO_SOURCE_ID = "b263d5d7-9659-488f-939d-7d558c1d2297";
const SOURCE_LIMIT = 15 * 1024 * 1024;
type Admin = Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];
type LooseRpc = { rpc(name: string, args: Record<string, unknown>): PromiseLike<{ data: any; error: { message?: string } | null }> };

async function call(admin: Admin, name: string, args: Record<string, unknown>) {
  const result = await (admin as unknown as LooseRpc).rpc(name, args);
  if (result.error) throw new Error("Photo operation rejected");
  return result.data;
}

/**
 * Stores the exact CSV privately and records a held, photo-only receipt with VIN+stock proof.
 * Never writes inventory. `reviewer` must be the current owner who saved the inactive mapping.
 */
export async function holdPhotoSource(admin: Admin, bytes: Uint8Array, modifiedIso: string, reviewer: string | null) {
  const source = await admin.from("feed_sources").select("dealership_id,status").eq("id", HILINE_PHOTO_SOURCE_ID).single();
  const saved = await admin.from("feed_source_activation").select("headers,active,photos_authorized,reviewed_by").eq("source_id", HILINE_PHOTO_SOURCE_ID).single();
  if (source.error || source.data?.dealership_id !== HILINE_PHOTO_DEALERSHIP || source.data.status !== "draft" || saved.error || saved.data?.active || !saved.data?.photos_authorized || !saved.data.reviewed_by) throw new Error("Inactive owner-reviewed source required");
  if (reviewer && saved.data.reviewed_by !== reviewer) throw new Error("Reviewer mismatch");
  const stillOwner = await admin.rpc("has_dealership_role", { _user_id: saved.data.reviewed_by, _dealership_id: HILINE_PHOTO_DEALERSHIP, _roles: ["owner"] });
  if (stillOwner.error || stillOwner.data !== true) throw new Error("Reviewing owner no longer authorized");
  const modified = Date.parse(modifiedIso);
  if (!Number.isFinite(modified) || modified > Date.now() + 60_000 || Date.now() - modified > 48 * 3600_000) throw new Error("Fresh source timestamp required");
  const headers = z.array(z.string()).parse(saved.data.headers);
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  const vehicles = await admin.from("vehicles").select("id,vin,stock_number,status").eq("dealership_id", HILINE_PHOTO_DEALERSHIP).limit(5001);
  if (vehicles.error || !vehicles.data || vehicles.data.length > 5000) throw new Error("Inventory readback failed");
  const proof = await verifyPhotoSource(text, headers, vehicles.data);
  const hash = await sha256Hex(bytes);
  const deliveryId = `photo-${hash.slice(0, 48)}`;
  const path = `${HILINE_PHOTO_DEALERSHIP}/${HILINE_PHOTO_SOURCE_ID}/${hash}.csv`;
  const put = await admin.storage.from("feed-quarantine").upload(path, bytes, { contentType: "text/csv", upsert: false });
  if (put.error) {
    const prior = await admin.storage.from("feed-quarantine").download(path);
    if (prior.error || !prior.data || prior.data.size !== bytes.length) throw new Error("Private CSV storage unconfirmed");
    if (await sha256Hex(new Uint8Array(await prior.data.arrayBuffer())) !== hash) throw new Error("Stored CSV conflicts");
  }
  const record = await admin.from("feed_delivery_receipts").upsert({ source_id: HILINE_PHOTO_SOURCE_ID, dealership_id: HILINE_PHOTO_DEALERSHIP, delivery_id: deliveryId, content_sha256: hash, bytes: bytes.length, object_path: path, source_modified_at: new Date(modified).toISOString(), status: "held", stored_at: new Date().toISOString(), review: proof }, { onConflict: "source_id,content_sha256" }).select("id").single();
  if (record.error) throw new Error("Source receipt unconfirmed");
  return { state: "photo_source_held", receiptId: record.data.id, csvHash: hash, rows: proof.rows, matched: proof.matched, unmatched: proof.unmatched, absent: proof.absent, urlCount: proof.urlCount };
}

class BridgeAuthError extends Error {}

async function authenticate(admin: Admin, request: Request, op: BridgeOp, body: Uint8Array, extra: string) {
  let parsed;
  try { parsed = parseBridgeHeaders(request.headers); } catch (e) { throw new BridgeAuthError(e instanceof Error ? e.message : "Unauthorized"); }
  const key = await admin.from("photo_bridge_keys").select("id,dealership_id,public_key,revoked_at").eq("key_id", parsed.keyId).maybeSingle();
  if (key.error || !key.data || key.data.revoked_at || key.data.dealership_id !== HILINE_PHOTO_DEALERSHIP) throw new BridgeAuthError("Unknown or revoked bridge key");
  const message = bridgeCanonical("POST", `/api/public/photos/hiline/bridge/${op}`, parsed.timestamp, parsed.nonce, await sha256Hex(body), extra);
  if (!await verifyBridgeSignature(key.data.public_key, parsed.signature, message)) throw new BridgeAuthError("Invalid bridge signature");
  // Single-use nonce: primary-key conflict means replay.
  const nonce = await admin.from("photo_bridge_nonces").insert({ key_id: parsed.keyId, nonce: parsed.nonce });
  if (nonce.error) throw new BridgeAuthError("Replayed bridge request");
  await admin.from("photo_bridge_keys").update({ last_used_at: new Date().toISOString() }).eq("id", key.data.id);
  if (Math.random() < 0.02) await admin.from("photo_bridge_nonces").delete().lt("seen_at", new Date(Date.now() - 86400_000).toISOString());
  return { keyId: parsed.keyId };
}

async function ownedItem(admin: Admin, itemId: string) {
  const item = await admin.from("photo_transfer_items").select("id,job_id,dealership_id,vehicle_id").eq("id", itemId).single();
  if (item.error || item.data.dealership_id !== HILINE_PHOTO_DEALERSHIP) throw new Error("Item rejected");
  const job = await admin.from("photo_transfer_jobs").select("id,owner_id,phase,dealership_id").eq("id", item.data.job_id).single();
  if (job.error || job.data.dealership_id !== HILINE_PHOTO_DEALERSHIP || !bridgePhaseAllowed(job.data.phase)) throw new Error("Phase locked");
  return { item: item.data, job: job.data };
}

export async function handlePhotoBridge(request: Request, rawOp: string) {
  if (!(BRIDGE_OPS as readonly string[]).includes(rawOp)) return Response.json({ error: "Unknown operation" }, { status: 404 });
  const op = rawOp as BridgeOp;
  const limit = op === "source" || op === "daily" ? SOURCE_LIMIT : op === "bytes" ? PHOTO_UPLOAD_BYTES : 4096;
  const body = await readBoundedBody(request, limit);
  if (!body) return Response.json({ error: "Request too large" }, { status: 413 });
  const receiptHeader = op === "bytes" ? request.headers.get("x-photo-receipt") ?? "" : "";
  const extra = op === "source" || op === "daily" ? request.headers.get("x-source-modified-at") ?? "" : receiptHeader;
  const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
  try {
    await authenticate(admin, request, op, body, extra);
  } catch (e) {
    if (e instanceof BridgeAuthError) return Response.json({ error: e.message }, { status: 401 });
    return Response.json({ error: "Bridge authentication unavailable" }, { status: 503 });
  }
  try {
    if (op === "daily") {
      const policy = await admin.from("feed_daily_policies").select("enabled").eq("source_id", HILINE_PHOTO_SOURCE_ID).maybeSingle();
      if (policy.error) throw new Error("Daily policy unavailable");
      if (!policy.data?.enabled) return Response.json({ state: "disabled" });
      if (!centralDeliveryDay(extra)) {
        await admin.from("feed_daily_policies").update({ last_error: "Waiting for today's Central-time DealerSync delivery; no inventory changed" }).eq("source_id", HILINE_PHOTO_SOURCE_ID);
        return Response.json({ state: "waiting_for_delivery" });
      }
      if (!request.headers.get("content-type")?.startsWith("text/csv")) throw new Error("CSV required");
      const held = await holdPhotoSource(admin, body, extra, null);
      const saved = await admin.from("feed_source_activation").select("headers,mapping").eq("source_id", HILINE_PHOTO_SOURCE_ID).single();
      if (saved.error) throw new Error("Mapping unavailable");
      const headers = z.array(z.string()).parse(saved.data.headers);
      const mapping = z.record(z.string(), z.string()).parse(saved.data.mapping);
      const rows = prepareDailyRows(new TextDecoder("utf-8", { fatal: true }).decode(body), headers, mapping);
      const result = await call(admin, "commit_hiline_daily", { p_source: HILINE_PHOTO_SOURCE_ID, p_receipt: held.receiptId, p_rows: rows });
      // Refresh exact VIN+stock proofs after newly inserted vehicles, then queue only unseen hashes.
      const refreshed = await holdPhotoSource(admin, body, extra, null);
      const photos = await call(admin, "queue_hiline_daily_photos", { p_source: HILINE_PHOTO_SOURCE_ID, p_receipt: refreshed.receiptId });
      return Response.json({ ...result, ...photos });
    }
    if (op === "ping") return Response.json({ state: "bridge_key_accepted", dealership: "HiLineMotors", canary: bridgePhaseAllowed("canary"), bulk: bridgePhaseAllowed("covers") });
    if (op === "source") {
      if (!request.headers.get("content-type")?.startsWith("text/csv")) throw new Error("CSV required");
      return Response.json(await holdPhotoSource(admin, body, extra, null));
    }
    if (op === "claim") {
      const jobs = await admin.from("photo_transfer_jobs").select("id,owner_id,phase,state,daily_source_id").eq("dealership_id", HILINE_PHOTO_DEALERSHIP).in("state", ["queued", "running", "partial"]).order("created_at").limit(500);
      if (jobs.error) throw new Error("Job lookup failed");
      for (const job of jobs.data ?? []) {
        if (!bridgePhaseAllowed(job.phase)) continue;
        if (job.daily_source_id) {
          const policy = await admin.from("feed_daily_policies").select("enabled,photos,owner_id").eq("source_id", job.daily_source_id).maybeSingle();
          if (!policy.data?.enabled || policy.data.photos === "off" || policy.data.owner_id !== job.owner_id) continue;
        }
        const lease = await call(admin, "photo_transfer_claim", { p_owner: job.owner_id, p_job: job.id });
        if (lease?.state !== "leased") { if (lease?.state === "busy") return Response.json({ state: "busy" }); continue; }
        const vehicle = await admin.from("vehicles").select("vin,stock_number").eq("id", lease.vehicleId).eq("dealership_id", HILINE_PHOTO_DEALERSHIP).single();
        if (vehicle.error) throw new Error("Vehicle lookup failed");
        return Response.json({ ...lease, phase: job.phase, vin: vehicle.data.vin, stock: vehicle.data.stock_number });
      }
      const waiting = await admin.from("photo_transfer_items").select("id").eq("dealership_id", HILINE_PHOTO_DEALERSHIP).in("state", ["queued", "leased", "stored"]).limit(1);
      if (waiting.error) throw new Error("Photo queue status unavailable");
      if (waiting.data?.length) return Response.json({ state: "waiting_retry" });
      return Response.json({ state: "idle" });
    }
    if (op === "fail") {
      const input = z.object({ itemId: z.string().uuid(), leaseToken: z.string().uuid(), code: z.string().regex(/^[A-Z_]{3,40}$/) }).strict().parse(JSON.parse(new TextDecoder().decode(body)));
      const { job } = await ownedItem(admin, input.itemId);
      return Response.json(await call(admin, "photo_transfer_fail", { p_owner: job.owner_id, p_item: input.itemId, p_lease: input.leaseToken, p_code: input.code }));
    }
    // bytes
    if (request.headers.get("content-type") !== "image/jpeg" || receiptHeader.length > 2048) throw new Error("Invalid byte receipt");
    const receipt = photoReceiptSchema.parse(JSON.parse(receiptHeader));
    if (receipt.sanitizer !== BRIDGE_SANITIZER || body.length !== receipt.bytes) throw new Error("Receipt mismatch");
    if (await sha256Hex(body) !== receipt.contentHash) throw new Error("Byte checksum mismatch");
    const dims = jpegDimensions(body);
    if (dims.width !== receipt.width || dims.height !== receipt.height) throw new Error("Dimension mismatch");
    const { item, job } = await ownedItem(admin, receipt.itemId);
    if (item.job_id !== receipt.jobId) throw new Error("Job mismatch");
    const ports: PhotoIntakePorts = {
      claim: async () => undefined,
      prepare: (r, owner) => call(admin, "photo_transfer_prepare", { p_owner: owner, p_receipt: r }),
      put: async (path, data) => {
        const result = await admin.storage.from("vehicle-photos").upload(path, data, { contentType: "image/jpeg", upsert: false });
        if (result.error) {
          const existing = await admin.storage.from("vehicle-photos").download(path);
          if (existing.error || !existing.data || existing.data.size !== receipt.bytes) throw new Error("Upload failed");
          if (await sha256Hex(new Uint8Array(await existing.data.arrayBuffer())) !== receipt.contentHash) throw new Error("Stored bytes conflict");
        }
      },
      commit: (itemId, lease, owner) => call(admin, "photo_transfer_commit", { p_owner: owner, p_item: itemId, p_lease: lease }),
      fail: async (itemId, lease, owner, code) => { await call(admin, "photo_transfer_fail", { p_owner: owner, p_item: itemId, p_lease: lease, p_code: code }); },
    };
    return Response.json(await persistSanitizedPhoto(ports, receipt, body, job.owner_id));
  } catch {
    if (op === "daily") {
      await admin.from("feed_daily_policies").update({ last_error: "Daily sync failed: inspect mapping, identity, delivery or photo authorization" }).eq("source_id", HILINE_PHOTO_SOURCE_ID);
      await admin.from("audit_events").insert({ dealership_id: HILINE_PHOTO_DEALERSHIP, action: "feed.daily_failed", entity: "feed_source", entity_id: HILINE_PHOTO_SOURCE_ID, details: { error: "Daily bridge sync rejected; inventory transaction not confirmed" } });
    }
    // Never echo source URLs, database errors or identities.
    return Response.json({ error: "Bridge operation rejected; check owner job status" }, { status: 422 });
  }
}
