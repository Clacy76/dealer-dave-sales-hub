import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { z } from "zod";
import { STAGED_FEED_BUCKET } from "./staged";
import type { DurableReceipt, StagedFeedStore } from "./staged-ingest.server";

type Admin = SupabaseClient<Database>;
type DbError = { message: string } | null;
type LooseAdmin = {
  rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: DbError }>;
  from: (table: string) => {
    select: (columns: string) => {
      eq: (column: string, value: string) => {
        maybeSingle: () => Promise<{ data: unknown; error: DbError }>;
      };
    };
  };
};

const receiptSchema = z.object({
  id: z.string().uuid(), source_id: z.string().uuid(), dealership_id: z.string().uuid(),
  delivery_id: z.string(), content_sha256: z.string().regex(/^[a-f0-9]{64}$/),
  bytes: z.number().int().positive(), object_path: z.string(),
  received_at: z.string(), status: z.enum(["reserved", "stored", "processing", "held", "imported"]),
  lease_token: z.string().uuid().nullish(), lease_expires_at: z.string().nullish(), attempts: z.number().int().nullish(),
}).transform(r => ({
  id: r.id, sourceId: r.source_id, dealershipId: r.dealership_id, deliveryId: r.delivery_id,
  contentSha256: r.content_sha256, bytes: r.bytes, objectPath: r.object_path, receivedAt: r.received_at,
  status: r.status, leaseToken: r.lease_token, leaseExpiresAt: r.lease_expires_at, attempts: r.attempts ?? 0,
} satisfies DurableReceipt));

async function rpc<T>(admin: Admin, name: string, args: Record<string, unknown>, parse: (value: unknown) => T): Promise<T> {
  const { data, error } = await (admin as unknown as LooseAdmin).rpc(name, args);
  if (error) throw new Error(error.message.slice(0, 500));
  return parse(data);
}
const one = (value: unknown) => Array.isArray(value) ? value[0] : value;
const receipt = (value: unknown) => receiptSchema.parse(one(value));

async function sha256Bytes(bytes: Uint8Array): Promise<string> {
  const exact = Uint8Array.from(bytes);
  const digest = await crypto.subtle.digest("SHA-256", exact.buffer);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
}

export function createSupabaseStagedFeedStore(admin: Admin): StagedFeedStore {
  return {
    reserve: (r, sourceModifiedAt) => rpc(admin, "reserve_feed_delivery", {
      _source_id: r.sourceId, _delivery_id: r.deliveryId, _content_sha256: r.contentSha256,
      _bytes: r.bytes, _object_path: r.objectPath, _source_modified_at: sourceModifiedAt,
    }, receipt),
    async putAndVerify(r, bytes) {
      if (bytes.byteLength !== r.bytes || await sha256Bytes(bytes) !== r.contentSha256) throw new Error("Prepared byte identity mismatch");
      const bucket = admin.storage.from(STAGED_FEED_BUCKET);
      const { error } = await bucket.upload(r.objectPath, bytes, { contentType: r.objectPath.endsWith(".xml") ? "application/xml; charset=utf-8" : "text/csv; charset=utf-8", upsert: true });
      if (error) throw new Error(`Private staging upload failed: ${error.message}`.slice(0, 500));
      const { data, error: readError } = await bucket.download(r.objectPath);
      if (readError || !data) throw new Error("Private staging read-back failed");
      const stored = new Uint8Array(await data.arrayBuffer());
      if (stored.byteLength !== r.bytes || await sha256Bytes(stored) !== r.contentSha256) throw new Error("Stored hash mismatch");
    },
    finalize: r => rpc(admin, "finalize_feed_delivery", { _receipt_id: r.id, _content_sha256: r.contentSha256, _bytes: r.bytes }, receipt),
    claim: r => rpc(admin, "claim_feed_delivery", { _receipt_id: r.id }, receipt),
    activation: async sourceId => {
      const { data, error } = await (admin as unknown as LooseAdmin).from("feed_source_activation").select("*").eq("source_id", sourceId).maybeSingle();
      if (error) throw new Error(error.message.slice(0, 500));
      if (!data) throw new Error("Owner mapping approval is unavailable");
      return data;
    },
    existing: async dealershipId => {
      const { data, error } = await admin.from("vehicles").select("vin, stock_number, price, status").eq("dealership_id", dealershipId).limit(5000);
      if (error) throw new Error("Saved inventory could not be read for reconciliation");
      return data ?? [];
    },
    hold: async (r, reason, review) => {
      await rpc(admin, "hold_feed_delivery", { _receipt_id: r.id, _lease_token: r.leaseToken, _reason: reason, _review: review ?? {} }, () => undefined);
    },
    fail: async (r, message) => {
      await rpc(admin, "fail_feed_delivery", { _receipt_id: r.id, _lease_token: r.leaseToken, _reason: message.slice(0, 500) }, () => undefined);
    },
    commit: ({ receipt: r, rows, errors, totalRows, review }) => rpc(admin, "commit_staged_feed_delivery", {
      _receipt_id: r.id, _lease_token: r.leaseToken, _rows: rows, _errors: errors, _total_rows: totalRows, _review: review,
    }, value => z.string().uuid().parse(value)),
  };
}
