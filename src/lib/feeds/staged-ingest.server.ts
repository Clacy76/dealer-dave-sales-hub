import { z } from "zod";
import { parseFeed, mappingFromNames } from "./parse";
import { validateRows, type RowError, type ValidRow } from "@/lib/inventory/csv";
import { reviewInventorySnapshot } from "./snapshot";
import { activationRecord, checkedHeaderMapping, headerFingerprint, STAGED_FEED_MAX_ATTEMPTS, type StagedActivation } from "./staged";
import type { InventoryIdentity } from "@/lib/inventory/review";
import type { prepareDirectReceipt } from "./direct-stage.server";

export type PreparedDirectReceipt = Awaited<ReturnType<typeof prepareDirectReceipt>>;
export type ReceiptStatus = "reserved" | "stored" | "processing" | "held" | "imported";
export type DurableReceipt = PreparedDirectReceipt["receipt"] & {
  id: string;
  status: ReceiptStatus;
  leaseToken?: string | null | undefined;
  leaseExpiresAt?: string | null | undefined;
  attempts?: number | undefined;
};
export type ReceiptReview = {
  totalRows: number; validRows: number; duplicates: number; blockers: string[];
  errors: RowError[]; photoUrls: number; rejectedPhotoUrls: number;
  diff?: unknown; missingPercent?: number;
};

export interface StagedFeedStore {
  reserve(receipt: PreparedDirectReceipt["receipt"], sourceModifiedAt: string): Promise<DurableReceipt>;
  putAndVerify(receipt: DurableReceipt, bytes: Uint8Array): Promise<void>;
  finalize(receipt: DurableReceipt): Promise<DurableReceipt>;
  claim(receipt: DurableReceipt): Promise<DurableReceipt>;
  activation(sourceId: string): Promise<unknown>;
  existing(dealershipId: string): Promise<InventoryIdentity[]>;
  hold(receipt: DurableReceipt, reason: string, review?: ReceiptReview): Promise<void>;
  fail(receipt: DurableReceipt, message: string): Promise<void>;
  commit(input: {
    receipt: DurableReceipt; activation: StagedActivation; rows: ValidRow[]; errors: RowError[];
    totalRows: number; review: ReceiptReview;
  }): Promise<string>;
}

export type StagedFeedResult =
  | { status: "imported"; receiptId: string; importId: string }
  | { status: "duplicate"; receiptId: string; deliveryStatus: ReceiptStatus }
  | { status: "processing"; receiptId: string }
  | { status: "held"; receiptId: string; reason: string };

function reviewSummary(r: ReturnType<typeof reviewInventorySnapshot>): ReceiptReview {
  return {
    totalRows: r.totalRows, validRows: r.validRows, duplicates: r.duplicates,
    blockers: r.blockers, errors: r.errors, photoUrls: r.photoUrls,
    rejectedPhotoUrls: r.rejectedPhotoUrls, diff: r.diff, missingPercent: r.missingPercent,
  };
}

async function hold(receipt: DurableReceipt, store: StagedFeedStore, reason: string, review?: ReceiptReview): Promise<StagedFeedResult> {
  await store.hold(receipt, reason.slice(0, 500), review);
  return { status: "held", receiptId: receipt.id, reason };
}

/** Durable staging and lease-fenced processing. Only store.commit may mutate inventory. */
export async function receivePreparedReceipt(
  prepared: PreparedDirectReceipt,
  sourceModifiedAt: string,
  store: StagedFeedStore,
): Promise<StagedFeedResult> {
  let receipt = await store.reserve(prepared.receipt, sourceModifiedAt);
  if (receipt.sourceId !== prepared.receipt.sourceId || receipt.dealershipId !== prepared.receipt.dealershipId || receipt.contentSha256 !== prepared.receipt.contentSha256) {
    throw new Error("Receipt identity mismatch");
  }
  if (receipt.status === "imported" || receipt.status === "held") {
    return { status: "duplicate", receiptId: receipt.id, deliveryStatus: receipt.status };
  }
  if (receipt.status === "reserved") {
    await store.putAndVerify(receipt, prepared.bytes);
    receipt = await store.finalize(receipt);
  }
  if (receipt.status !== "stored" && receipt.status !== "processing") throw new Error("Receipt cannot be processed");

  receipt = await store.claim(receipt);
  if (receipt.status === "imported" || receipt.status === "held") return { status: "duplicate", receiptId: receipt.id, deliveryStatus: receipt.status };
  if (receipt.status !== "processing" || !receipt.leaseToken) return { status: "processing", receiptId: receipt.id };

  try {
    const activation = activationRecord(await store.activation(receipt.sourceId));
    if (!activation.active || activation.dealershipId !== receipt.dealershipId) return await hold(receipt, store, "Owner mapping approval is not active");
    checkedHeaderMapping(activation.headers, activation.mapping);

    let review: ReturnType<typeof reviewInventorySnapshot>;
    try {
      const parsed = parseFeed(prepared.text, activation.format);
      const actualHeaderHash = await headerFingerprint(parsed.headers);
      if (actualHeaderHash !== activation.headerSha256 || JSON.stringify(parsed.headers) !== JSON.stringify(activation.headers)) {
        return await hold(receipt, store, "Feed headers changed; owner mapping review is required");
      }
      const existing = await store.existing(receipt.dealershipId);
      review = reviewInventorySnapshot(prepared.text, {
        dealershipId: receipt.dealershipId,
        provider: activation.provider,
        fileName: activation.fileName,
        format: activation.format,
        providerDealerId: activation.providerDealerId,
        mapping: activation.mapping,
        imageColumn: activation.imageColumn,
        minRows: activation.minRows,
        maxMissingPercent: activation.maxMissingPercent,
        fullSnapshotConfirmed: true,
        consent: true,
        photosAuthorized: activation.photosAuthorized,
      }, existing, sourceModifiedAt);
    } catch (error) {
      return await hold(receipt, store, error instanceof Error ? error.message : "Snapshot validation failed");
    }

    const summary = reviewSummary(review);
    if (!review.snapshotValidated || review.blockers.length) return await hold(receipt, store, "Snapshot held for owner review", summary);

    // Re-derive commit rows from the exact staged text; never trust browser-supplied rows.
    const parsed = parseFeed(prepared.text, activation.format);
    const checked = validateRows(parsed.rows, mappingFromNames(activation.mapping, parsed.headers));
    if (checked.errors.length || checked.duplicates.length || !checked.valid.length) {
      return await hold(receipt, store, "Commit validation changed; inventory was not written", summary);
    }
    const importId = await store.commit({ receipt, activation, rows: checked.valid, errors: checked.errors, totalRows: parsed.rows.length, review: summary });
    if (!z.string().uuid().safeParse(importId).success) throw new Error("Commit returned an invalid import identity");
    return { status: "imported", receiptId: receipt.id, importId };
  } catch (error) {
    await store.fail(receipt, error instanceof Error ? error.message : "Staged feed processing failed");
    if ((receipt.attempts ?? 1) >= STAGED_FEED_MAX_ATTEMPTS) return { status: "held", receiptId: receipt.id, reason: "Retry limit reached; owner review required" };
    throw error;
  }
}
