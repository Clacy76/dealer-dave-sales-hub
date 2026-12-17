import { describe, expect, it, vi } from "vitest";
import { sha256 } from "@/lib/inventory/csv";

vi.mock("../release-gates", () => ({ LIVE_FEED_INGESTION_ENABLED: true, requireReleaseGate: vi.fn() }));

import { ingest } from "./ingest.server";
import { SFTP_SKIP_REASONS } from "./sftp-sync";

function fakeAdmin(previousContentHash: string | null) {
  const runUpdates: Record<string, unknown>[] = [];
  const sourceUpdates: Record<string, unknown>[] = [];
  const rpc = vi.fn();
  const admin = {
    from(table: string) {
      if (table === "feed_runs") return {
        insert: () => ({ select: () => ({ single: async () => ({ data: { id: "run-1" } }) }) }),
        select: () => ({ eq: () => ({ eq: () => ({ order: () => ({ limit: () => ({ maybeSingle: async () => ({ data: previousContentHash ? { content_sha256: previousContentHash } : null }) }) }) }) }) }),
        update: (value: Record<string, unknown>) => { runUpdates.push(value); return { eq: async () => ({ error: null }) }; },
      };
      if (table === "feed_sources") return {
        update: (value: Record<string, unknown>) => { sourceUpdates.push(value); return { eq: async () => ({ error: null }) }; },
      };
      if (table === "audit_events") return { insert: async () => ({ error: null }) };
      throw new Error(`Unexpected table ${table}`);
    },
    rpc,
  };
  return { admin, runUpdates, sourceUpdates, rpc };
}

const source = {
  id: "source-1", dealership_id: "dealer-1", name: "vauto", transport: "sftp",
  status: "active", schedule_minutes: 1440, consecutive_failures: 0,
};

describe("scheduled SFTP ingest", () => {
  it.each(["schedule", "manual"] as const)("records an unchanged %s delivery as skipped and never calls the inventory importer", async trigger => {
    const text = "VIN,Stock\n1,1\n";
    const fake = fakeAdmin(await sha256(text));
    const result = await ingest(fake.admin as never, source as never, trigger, async () => ({
      text, contentType: "text/csv", fileName: "MP14690.csv", modifiedAt: Date.now() - 60_000,
    }));
    expect(result).toMatchObject({ ok: true, skipped: true, reason: SFTP_SKIP_REASONS.unchanged });
    expect(fake.runUpdates[0]).toMatchObject({ status: "skipped", diagnosis: SFTP_SKIP_REASONS.unchanged });
    expect(fake.sourceUpdates[0]).toMatchObject({ consecutive_failures: 0, last_error: null });
    expect(fake.rpc).not.toHaveBeenCalled();
  });

  it.each(["schedule", "manual"] as const)("records a stale %s delivery without importing or counting a connection failure", async trigger => {
    const fake = fakeAdmin(null);
    const result = await ingest(fake.admin as never, source as never, trigger, async () => ({
      text: "VIN,Stock\n1,1\n", contentType: "text/csv", fileName: "old.csv", modifiedAt: Date.now() - 37 * 60 * 60 * 1000,
    }));
    expect(result).toMatchObject({ ok: true, skipped: true, reason: SFTP_SKIP_REASONS.stale });
    expect(fake.sourceUpdates[0]).toMatchObject({ consecutive_failures: 0, last_error: SFTP_SKIP_REASONS.stale });
    expect(fake.rpc).not.toHaveBeenCalled();
  });
});
