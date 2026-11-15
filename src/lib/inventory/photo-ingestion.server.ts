import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { readBoundedBody } from "../stips/bounded-body";
import { HILINE_PHOTO_DEALERSHIP } from "./photo-csv";
import { PHOTO_BYTE_INGESTION_ENABLED, PHOTO_UPLOAD_BYTES, jpegDimensions, photoJobSchema, photoReceiptSchema, receiptSigningText } from "./photo-ingestion";
import { verifyPhotoSource } from './photo-source';

export type PhotoIntakePorts = {
  claim(jobId: string, ownerId: string): Promise<unknown>;
  prepare(receipt: ReturnType<typeof photoReceiptSchema.parse>, ownerId: string): Promise<{ path: string; committed: boolean }>;
  put(path: string, bytes: Uint8Array): Promise<void>;
  commit(itemId: string, lease: string, ownerId: string): Promise<unknown>;
  fail(itemId: string, lease: string, ownerId: string, code: string): Promise<void>;
};

/** No URL fetching. An ambiguous commit keeps deterministic bytes for reconciliation, never deletes a possibly committed cover. */
export async function persistSanitizedPhoto(ports: PhotoIntakePorts, receipt: ReturnType<typeof photoReceiptSchema.parse>, bytes: Uint8Array, ownerId: string) {
  const state = await ports.prepare(receipt, ownerId);
  if (state.committed) return { state: "already_committed" };
  try {
    await ports.put(state.path, bytes);
    await ports.commit(receipt.itemId, receipt.leaseToken, ownerId);
    return { state: "committed_private" };
  } catch {
    // Stored path remains attached to a durable item. No hidden deletion on a timeout.
    await ports.fail(receipt.itemId, receipt.leaseToken, ownerId, "UPLOAD_OR_COMMIT_UNCONFIRMED").catch(() => undefined);
    throw new Error("Private photo completion unconfirmed; retry or reconcile the recorded item");
  }
}

async function authenticatedOwner(request: Request) {
  const url = process.env['SUPABASE_URL'];
  const key = process.env['SUPABASE_PUBLISHABLE_KEY'];
  const header = request.headers.get("authorization");
  if (!url || !key || !header?.startsWith("Bearer ")) throw new Error("Owner authentication required");
  const token = header.slice(7);
  const userClient = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: header }, fetch: (input, init) => {
    const headers = new Headers(init?.headers); headers.set("apikey", key); return fetch(input, { ...init, headers });
  } } });
  const { data, error } = await userClient.auth.getUser(token);
  if (error || !data.user) throw new Error("Owner authentication required");
  const role = await userClient.rpc("has_dealership_role", { _user_id: data.user.id, _dealership_id: HILINE_PHOTO_DEALERSHIP, _roles: ["owner"] });
  if (role.error || role.data !== true) throw new Error("Verified HiLine owner required");
  return data.user.id;
}

type ProposalRpc = { rpc(name: string, args: Record<string, unknown>): PromiseLike<{ data: any; error: unknown }> };
async function rpc(client: ReturnType<typeof createClient>, name: string, args: Record<string, unknown>) {
  const result = await (client as unknown as ProposalRpc).rpc(name, args);
  if (result.error) throw new Error("Photo operation rejected");
  return result.data;
}

export async function handlePhotoIntake(request: Request, kind: "jobs" | "bytes" | "source") {
  // Checked before reading body, auth, storage or database: impossible to execute this turn.
  if (!PHOTO_BYTE_INGESTION_ENABLED) return Response.json({ state: "BLOCKED", reason: "Private intake tables provisioned; secure Cloudways source access, sanitizer secret and tested canary activation required" }, { status: 503 });
  try {
    const ownerId = await authenticatedOwner(request);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Untyped proposal adapter is isolated here; generated live schema is deliberately unchanged.
    const client = supabaseAdmin as unknown as ReturnType<typeof createClient>;
    if (kind === 'source') {
      const sourceId = 'b263d5d7-9659-488f-939d-7d558c1d2297';
      const source = await supabaseAdmin.from('feed_sources').select('dealership_id,status').eq('id', sourceId).single();
      const saved = await supabaseAdmin.from('feed_source_activation').select('headers,active,photos_authorized,reviewed_by').eq('source_id', sourceId).single();
      if (source.error || source.data?.dealership_id !== HILINE_PHOTO_DEALERSHIP || source.data.status !== 'draft' || saved.error || saved.data?.active || !saved.data?.photos_authorized || saved.data.reviewed_by !== ownerId) throw new Error('Inactive owner-reviewed source required');
      const headers = z.array(z.string()).parse(saved.data.headers);
      const bytes = await readBoundedBody(request, 10 * 1024 * 1024);
      if (!bytes) return Response.json({ error: 'CSV too large' }, { status: 413 });
      const modified = request.headers.get('x-source-modified-at') ?? '';
      if (!Number.isFinite(Date.parse(modified)) || Date.parse(modified) > Date.now() || Date.now() - Date.parse(modified) > 48 * 60 * 60 * 1000) throw new Error('Fresh source timestamp required');
      const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      const vehicles = await supabaseAdmin.from('vehicles').select('id,vin,stock_number,status').eq('dealership_id', HILINE_PHOTO_DEALERSHIP).limit(5001);
      if (vehicles.error || !vehicles.data || vehicles.data.length > 5000) throw new Error('Inventory readback failed');
      const proof = await verifyPhotoSource(text, headers, vehicles.data);
      const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes).buffer))).map(v => v.toString(16).padStart(2, '0')).join('');
      const deliveryId = `photo-${hash}`;
      const path = `${HILINE_PHOTO_DEALERSHIP}/${sourceId}/${deliveryId}/${hash}.csv`;
      const put = await supabaseAdmin.storage.from('feed-quarantine').upload(path, bytes, { contentType: 'text/csv', upsert: false });
      if (put.error) {
        const prior = await supabaseAdmin.storage.from('feed-quarantine').download(path);
        if (prior.error || !prior.data || prior.data.size !== bytes.length) throw new Error('Private CSV storage unconfirmed');
        const priorHash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await prior.data.arrayBuffer()))).map(v => v.toString(16).padStart(2, '0')).join('');
        if (priorHash !== hash) throw new Error('Stored CSV conflicts');
      }
      const record = await supabaseAdmin.from('feed_delivery_receipts').upsert({ source_id: sourceId, dealership_id: HILINE_PHOTO_DEALERSHIP, delivery_id: deliveryId, content_sha256: hash, bytes: bytes.length, object_path: path, source_modified_at: new Date(modified).toISOString(), status: 'held', stored_at: new Date().toISOString(), review: proof }, { onConflict: 'source_id,content_sha256' }).select('id').single();
      if (record.error) throw new Error('Source receipt unconfirmed');
      return Response.json({ state: 'photo_source_held', receiptId: record.data.id, csvHash: hash, rows: proof.rows, matched: proof.matched, unmatched: proof.unmatched, absent: proof.absent, urlCount: proof.urlCount });
    }
    if (kind === "jobs") {
      const bytes = await readBoundedBody(request, 2 * 1024 * 1024);
      if (!bytes) return Response.json({ error: "Request too large" }, { status: 413 });
      const body = JSON.parse(new TextDecoder().decode(bytes));
      if (body.action === "create") {
        const job = photoJobSchema.parse(body.job);
        return Response.json(await rpc(client, "photo_transfer_create", { p_owner: ownerId, p_manifest: job }));
      }
      if (!/^[a-f0-9-]{36}$/.test(body.jobId ?? "")) throw new Error("Invalid job");
      if (body.action === "fail") {
        const failure = z.object({ action: z.literal("fail"), jobId: z.string().uuid(), itemId: z.string().uuid(), leaseToken: z.string().uuid() }).strict().parse(body);
        return Response.json(await rpc(client, "photo_transfer_fail", { p_owner: ownerId, p_item: failure.itemId, p_lease: failure.leaseToken, p_code: "SOURCE_OR_UPLOAD_UNCONFIRMED" }));
      }
      if (!["claim", "status", "pause", "review"].includes(body.action)) throw new Error("Invalid action");
      if (body.action === "review" && body.confirmation !== "APPROVE PRIVATE PHOTOS FOR DISPLAY") throw new Error("Explicit review required");
      return Response.json(await rpc(client, `photo_transfer_${body.action}`, { p_owner: ownerId, p_job: body.jobId }));
    }
    const encoded = request.headers.get("x-photo-receipt") ?? "";
    if (encoded.length > 2048 || request.headers.get("content-type") !== "image/jpeg") throw new Error("Invalid byte receipt");
    const receipt = photoReceiptSchema.parse(JSON.parse(encoded));
    const secret = process.env['DEALERSYNC_PHOTO_HELPER_SECRET'];
    const signature = request.headers.get("x-photo-signature") ?? "";
    if (!secret || !/^[a-f0-9]{64}$/.test(signature)) throw new Error("Trusted sanitizer signature required");
    const hmacKey = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    const signatureBytes = Uint8Array.from(signature.match(/../g) ?? [], h => parseInt(h, 16));
    if (!await crypto.subtle.verify("HMAC", hmacKey, signatureBytes, new TextEncoder().encode(receiptSigningText(receipt)))) throw new Error("Invalid sanitizer signature");
    const bytes = await readBoundedBody(request, PHOTO_UPLOAD_BYTES);
    if (!bytes || bytes.length !== receipt.bytes) throw new Error("Byte limit or receipt mismatch");
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(bytes).buffer))).map(v => v.toString(16).padStart(2, "0")).join("");
    if (hash !== receipt.contentHash) throw new Error("Byte checksum mismatch");
    const dimensions = jpegDimensions(bytes);
    if (dimensions.width !== receipt.width || dimensions.height !== receipt.height) throw new Error("Dimension receipt mismatch");
    const ports: PhotoIntakePorts = {
      claim: (jobId, owner) => rpc(client, "photo_transfer_claim", { p_job: jobId, p_owner: owner }),
      prepare: (r, owner) => rpc(client, "photo_transfer_prepare", { p_receipt: r, p_owner: owner }),
      put: async (path, data) => {
        const result = await client.storage.from("vehicle-photos").upload(path, data, { contentType: "image/jpeg", upsert: false });
        if (result.error) {
          // Duplicate object is only accepted after reading its exact bytes and verifying digest.
          const existing = await client.storage.from("vehicle-photos").download(path);
          if (existing.error || !existing.data || existing.data.size !== receipt.bytes) throw new Error("Upload failed");
          const saved = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", await existing.data.arrayBuffer()))).map(v => v.toString(16).padStart(2, "0")).join("");
          if (saved !== receipt.contentHash) throw new Error("Stored bytes conflict");
        }
      },
      commit: (item, lease, owner) => rpc(client, "photo_transfer_commit", { p_item: item, p_lease: lease, p_owner: owner }),
      fail: async (item, lease, owner, code) => { await rpc(client, "photo_transfer_fail", { p_item: item, p_lease: lease, p_owner: owner, p_code: code }); },
    };
    return Response.json(await persistSanitizedPhoto(ports, receipt, bytes, ownerId));
  } catch {
    // Never return source URLs, credentials, database errors or identities.
    return Response.json({ error: "Photo intake rejected or completion unconfirmed; inspect scoped job status" }, { status: 400 });
  }
}