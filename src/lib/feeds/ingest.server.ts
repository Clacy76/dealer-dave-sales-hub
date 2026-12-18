/** Server-only feed ingestion shared by manual runs, schedules and webhooks. */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { validateRows, sha256 } from "@/lib/inventory/csv";
import { parseFeed, mappingFromNames, missingRequired, type ParsedFeed } from "./parse";
import { safeFeedUrl, fetchApprovedFeed, backoffMinutes, PAUSE_AFTER_FAILURES } from "./security";
import { nextRunAfterSuccess } from "./schedule";
import { scheduledSftpDecision } from "./sftp-sync";
import { LIVE_FEED_INGESTION_ENABLED, requireReleaseGate } from "../release-gates";

type Admin = SupabaseClient<Database>;
export type FeedSource = Database["public"]["Tables"]["feed_sources"]["Row"];
const MAX_BYTES = 15 * 1024 * 1024;

export function diagnose(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("401") || m.includes("403")) return "The provider refused the credential. Check the token or login, and that this feed is authorized for DealerIQ.";
  if (m.includes("404")) return "The feed URL wasn't found. Ask the provider to confirm the exact export URL.";
  if (m.includes("timeout") || m.includes("abort")) return "The provider took too long to respond. We'll retry automatically with backoff.";
  if (m.includes("redirect")) return "The feed tried to redirect elsewhere. For safety we only fetch the exact URL; ask for the final URL.";
  if (m.includes("json") || m.includes("xml") || m.includes("records")) return "The file format changed or isn't a vehicle list. Run a test preview and remap columns.";
  if (m.includes("nothing to fetch")) return "Choose a CSV or XML file, or paste a sample, then press Test & preview again.";
  if (m.includes("vin or stock")) return "No VIN or stock column is mapped, so vehicles can't be matched safely.";
  if (m.includes("no valid")) return "Every row failed validation, so nothing was changed. Check the column mapping.";
  if (m.includes("approver")) return "The owner who approved this feed lost inventory access. An owner must re-approve it.";
  return "Unexpected error. Open the AI setup helper with this error for guidance.";
}

export async function fetchFeed(source: FeedSource, credential: string | null): Promise<{ text: string; contentType: string }> {
  requireReleaseGate(LIVE_FEED_INGESTION_ENABLED, "Live feed fetch");
  const url = source.url ? safeFeedUrl(source.url) : null;
  if (!url) throw new Error("Feed URL is missing or not an allowed public https address");
  const headers: Record<string, string> = { Accept: "text/csv, application/json, application/xml, text/xml, */*", "User-Agent": "DealerIQ-Feed/1.0" };
  if (source.auth_type !== "none") {
    if (!credential) throw new Error("Credential required but not saved");
    if (source.auth_type === "bearer") headers["Authorization"] = `Bearer ${credential}`;
    if (source.auth_type === "basic") headers["Authorization"] = `Basic ${btoa(credential)}`;
    if (source.auth_type === "header") headers[source.auth_header_name || "X-API-Key"] = credential;
  }
  // Empty until provider domains and a DNS/connected-IP enforcing egress service are approved.
  const res = await fetchApprovedFeed(url.href, [], headers);
  if (!res.ok) throw new Error(`Provider responded ${res.status}`);
  const len = Number(res.headers.get("content-length") ?? 0);
  if (len > MAX_BYTES) throw new Error("Feed larger than 15 MB");
  const text = await res.text();
  if (text.length > MAX_BYTES) throw new Error("Feed larger than 15 MB");
  return { text, contentType: res.headers.get("content-type") ?? "" };
}

export async function loadCredential(admin: Admin, sourceId: string) {
  const { data } = await admin.from("feed_source_secrets").select("credential, webhook_secret").eq("source_id", sourceId).maybeSingle();
  return { credential: data?.credential ?? null, webhookSecret: data?.webhook_secret ?? null };
}

/** Parse + validate without writing inventory. */
export function prepare(source: FeedSource, text: string, contentType: string) {
  const parsed: ParsedFeed = parseFeed(text, source.format as "auto", contentType);
  const names = (source.mapping ?? {}) as Record<string, string>;
  const missing = missingRequired(names);
  if (missing.length) throw new Error(`Map ${missing.join(", ")} before importing`);
  const result = validateRows(parsed.rows, mappingFromNames(names, parsed.headers));
  return { parsed, result };
}

export type FeedInput = { text: string; contentType: string; fileName?: string; modifiedAt?: number };

export async function ingest(admin: Admin, source: FeedSource, trigger: "manual" | "schedule" | "webhook", load: () => Promise<FeedInput>) {
  requireReleaseGate(LIVE_FEED_INGESTION_ENABLED, "Live feed ingestion");
  const { data: run } = await admin.from("feed_runs").insert({ source_id: source.id, dealership_id: source.dealership_id, trigger }).select("id").single();
  const runId = run?.id;
  if (!runId) throw new Error("Could not record feed run; nothing imported");
  try {
    const input = await load();
    const hash = await sha256(input.text);
    if ((trigger === "schedule" || trigger === "manual") && source.transport === "sftp") {
      const { data: previous } = await admin.from("feed_runs").select("content_sha256")
        .eq("source_id", source.id).eq("status", "succeeded").order("finished_at", { ascending: false }).limit(1).maybeSingle();
      const decision = scheduledSftpDecision({
        modifiedAt: input.modifiedAt,
        previousContentHash: previous?.content_sha256 ?? null,
        contentHash: hash,
        now: Date.now(),
      });
      if (decision.kind === "skip") {
        const now = new Date();
        await admin.from("feed_runs").update({ status: "skipped", diagnosis: decision.reason, content_sha256: hash, finished_at: now.toISOString() }).eq("id", runId);
        await admin.from("feed_sources").update({
          last_run_at: now.toISOString(), consecutive_failures: 0,
          last_error: decision.warning ? decision.reason : null,
          next_run_at: nextRunAfterSuccess(now, source.schedule_minutes).toISOString(),
        }).eq("id", source.id);
        return { ok: true as const, skipped: true as const, runId, reason: decision.reason };
      }
    }
    const { parsed, result } = prepare(source, input.text, input.contentType);
    if (!result.valid.length) throw new Error("No valid vehicle rows; nothing was changed");
    const { data: importId, error } = await admin.rpc("commit_feed_import", {
      _source_id: source.id, _file_name: `${input.fileName ?? source.name} (${trigger})`, _file_sha256: hash,
      _rows: result.valid as never, _errors: result.errors as never, _total_rows: parsed.rows.length,
    });
    if (error) throw new Error(error.message);
    const now = new Date();
    await admin.from("feed_runs").update({ status: "succeeded", detected_format: parsed.format, total_rows: parsed.rows.length, valid_rows: result.valid.length, error_rows: result.errors.length, import_id: importId, content_sha256: hash, finished_at: now.toISOString() }).eq("id", runId);
    await admin.from("feed_sources").update({ last_run_at: now.toISOString(), last_success_at: now.toISOString(), consecutive_failures: 0, last_error: null, next_run_at: nextRunAfterSuccess(now, source.schedule_minutes).toISOString() }).eq("id", source.id);
    return { ok: true as const, skipped: false as const, runId, importId, rows: result.valid.length, errors: result.errors.length };
  } catch (e) {
    const message = (e instanceof Error ? e.message : String(e)).slice(0, 500);
    const failures = source.consecutive_failures + 1;
    const now = new Date();
    await admin.from("feed_runs").update({ status: "failed", error: message, diagnosis: diagnose(message), finished_at: now.toISOString() }).eq("id", runId);
    await admin.from("feed_sources").update({ last_run_at: now.toISOString(), consecutive_failures: failures, last_error: message, status: failures >= PAUSE_AFTER_FAILURES ? "error" : source.status, next_run_at: new Date(now.getTime() + backoffMinutes(failures, 15) * 60_000).toISOString() }).eq("id", source.id);
    // Staff alert: visible in the dealership activity log and on the Integrations page.
    await admin.from("audit_events").insert({ dealership_id: source.dealership_id, actor_id: null, action: failures >= PAUSE_AFTER_FAILURES ? "feed.stopped" : "feed.failed", entity: "feed_source", entity_id: source.id, details: { error: message, failures } });
    return { ok: false as const, skipped: false as const, runId, error: message, diagnosis: diagnose(message) };
  }
}
