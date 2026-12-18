import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { autoMapFeed, mappingToNames, missingRequired } from "./parse";
import { validateRows } from "@/lib/inventory/csv";
import { mappingFromNames } from "./parse";
import { inventoryDiff } from "@/lib/inventory/review";
import { LIVE_FEED_INGESTION_ENABLED, requireReleaseGate } from "@/lib/release-gates";

const id = z.string().uuid();
type Ctx = { supabase: import("@supabase/supabase-js").SupabaseClient<import("@/integrations/supabase/types").Database>; userId: string };

async function requireManager(ctx: Ctx, sourceId: string) {
  const { data: source, error } = await ctx.supabase.from("feed_sources").select("*").eq("id", sourceId).maybeSingle();
  if (error || !source) throw new Error("Feed source not found");
  const { data: ok } = await ctx.supabase.rpc("is_dealer_manager", { _u: ctx.userId, _d: source.dealership_id });
  const { data: admin } = await ctx.supabase.rpc("has_role", { _user_id: ctx.userId, _role: "platform_admin" });
  if (!ok && !admin) throw new Error("Only owners and store admins can manage feeds");
  return source;
}

export const saveFeedSecret = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ sourceId: id, credential: z.string().min(1).max(4000).optional(), rotateWebhookSecret: z.boolean().optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const source = await requireManager(context, data.sourceId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const patch: { source_id: string; credential?: string; webhook_secret?: string; updated_at: string } = { source_id: source.id, updated_at: new Date().toISOString() };
    let webhookSecret: string | null = null;
    if (data.credential) patch.credential = data.credential;
    if (data.rotateWebhookSecret) {
      const bytes = crypto.getRandomValues(new Uint8Array(32));
      webhookSecret = "whsec_" + [...bytes].map(b => b.toString(16).padStart(2, "0")).join("");
      patch.webhook_secret = webhookSecret;
    }
    const { error } = await supabaseAdmin.from("feed_source_secrets").upsert(patch);
    if (error) throw new Error("Could not save credential");
    await supabaseAdmin.from("feed_sources").update({ ...(data.credential ? { has_credential: true } : {}), ...(webhookSecret ? { has_webhook_secret: true } : {}) }).eq("id", source.id);
    await supabaseAdmin.from("audit_events").insert({ dealership_id: source.dealership_id, actor_id: context.userId, action: webhookSecret ? "feed.webhook_secret_rotated" : "feed.credential_saved", entity: "feed_source", entity_id: source.id, details: {} });
    return { webhookSecret }; // shown once; never readable again
  });

export const testFeed = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ sourceId: id, sample: z.string().max(2_000_000).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const source = await requireManager(context, data.sourceId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { fetchFeed, loadCredential, diagnose } = await import("./ingest.server");
    const { parseFeed } = await import("./parse");
    const { data: run, error: runError } = await supabaseAdmin.from("feed_runs").insert({ source_id: source.id, dealership_id: source.dealership_id, trigger: "test" }).select("id").single();
    if (runError || !run) throw new Error("Could not record the test. Nothing was fetched or imported.");
    try {
      let text: string; let contentType = "";
      if (data.sample) text = data.sample;
      else if (source.transport !== "https_pull") throw new Error("This connection receives files, so there is nothing to fetch. Upload or paste a sample file to test it");
      else { const { credential } = await loadCredential(supabaseAdmin, source.id); ({ text, contentType } = await fetchFeed(source, credential)); }
      const parsed = parseFeed(text, source.format as "auto", contentType);
      const saved = (source.mapping ?? {}) as Record<string, string>;
      const suggested = mappingToNames(autoMapFeed(parsed.headers), parsed.headers);
      const names = Object.keys(saved).length ? saved : suggested;
      const result = validateRows(parsed.rows, mappingFromNames(names, parsed.headers));
      // Diff preview against stored inventory (read as the user, so RLS applies).
      const { data: existing, error: inventoryError } = await context.supabase.from("vehicles").select("vin, stock_number, price, status").eq("dealership_id", source.dealership_id);
      if (inventoryError) throw new Error("Saved inventory could not be read; no change preview is available.");
      const diff = inventoryDiff(result.valid, existing ?? []);
      const ok = !data.sample && missingRequired(names).length === 0 && result.valid.length > 0;
      await supabaseAdmin.from("feed_runs").update({ status: ok ? "succeeded" : data.sample ? "skipped" : "failed", detected_format: parsed.format, total_rows: parsed.rows.length, valid_rows: result.valid.length, error_rows: result.errors.length, error: ok || data.sample ? null : "Preview has no importable rows or no VIN/stock mapping", finished_at: new Date().toISOString() }).eq("id", run.id);
      return { ok: true as const, format: parsed.format, recordPath: parsed.recordPath ?? null, headers: parsed.headers.slice(0, 200), sample: parsed.rows.slice(0, 8).map(r => r.slice(0, 200)), totalRows: parsed.rows.length, suggested, valid: result.valid.length, errors: result.errors.slice(0, 50), duplicates: result.duplicates.length, diff, fromSample: Boolean(data.sample) };
    } catch (e) {
      const message = (e instanceof Error ? e.message : String(e)).slice(0, 500);
      await supabaseAdmin.from("feed_runs").update({ status: "failed", error: message, diagnosis: diagnose(message), finished_at: new Date().toISOString() }).eq("id", run.id);
      return { ok: false as const, error: message, diagnosis: diagnose(message) };
    }
  });

export const runFeedNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ sourceId: id, dealershipId: id.optional() }).parse(d))
  .handler(async ({ data, context }) => {
    let source = await requireManager(context, data.sourceId);
    if (data.dealershipId && source.dealership_id !== data.dealershipId) throw new Error("Feed source not found for this dealership");
    const { data: manager } = await context.supabase.rpc("is_dealer_manager", { _u: context.userId, _d: source.dealership_id });
    if (!manager && context.claims.aal !== "aal2") throw new Error("Platform administrators must complete two-step verification before importing");
    requireReleaseGate(LIVE_FEED_INGESTION_ENABLED, "Manual feed sync");
    if (source.transport === "sftp" && source.status !== "active") {
      // The caller's RPC checks management/MFA and saved connection prerequisites.
      const { error } = await context.supabase.rpc("approve_feed_source", { _source_id: source.id });
      if (error) throw new Error(error.message);
      source = await requireManager(context, data.sourceId);
    }
    if (source.status !== "active") throw new Error("Only active feeds can run");
    if (source.transport !== "https_pull" && source.transport !== "sftp") throw new Error("Only HTTPS and SFTP feeds can be run on demand");
    if (source.last_run_at && Date.now() - new Date(source.last_run_at).getTime() < 2 * 60_000) throw new Error("Please wait 2 minutes between runs");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { fetchFeed, loadCredential, ingest } = await import("./ingest.server");
    const { credential } = await loadCredential(supabaseAdmin, source.id);
    return await ingest(supabaseAdmin, source, "manual", async () => {
      if (source.transport !== "sftp") return fetchFeed(source, credential);
      const { fetchSftpFeed } = await import("./sftp-direct.server");
      return fetchSftpFeed(source, credential ?? "");
    });
  });

const SYSTEM = `You are the DealerIQ inventory setup assistant for car dealership staff (not shoppers).
Help them connect an inventory feed from vAuto (Cox Automotive), CDK Global, Tekion or a custom provider.
Rules: never claim DealerIQ has a direct API partnership with any provider; we support authorized HTTPS CSV/JSON/XML feed preparation and signed webhook preparation. For SFTP, direct staff to the SFTP inventory feed section: save the connection and password, then use Test connection & fetch. This read-only test requires a separately hosted, approved testing service; missing hosting is not an invalid SFTP password. Saving configuration does not deploy that service. Automatic imports remain disabled until their independent owner approval and release requirements pass.
Never ask for passwords in chat; tell them to paste credentials into the secure credential box.
When given feed headers, propose a mapping to these fields only: vin, stock_number, source_key, year, make, model, trim_level, body_style, exterior_color, interior_color, mileage, price, msrp, condition, status, engine, transmission, drivetrain, fuel_type, description, source_updated_at.
Note that photos are not imported from feeds yet. Explain errors plainly and give the next concrete step. Keep answers short, plain-language, and use bullet points.
Reply as JSON: {"reply": string, "mapping": object mapping field -> exact header name (only when headers were provided, else {}), "warnings": string[]}.`;

export const feedAssistant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    dealershipId: id,
    provider: z.enum(["vauto", "cdk", "tekion", "custom"]),
    question: z.string().min(1).max(2000),
    headers: z.array(z.string().max(200)).max(200).optional(),
    sample: z.array(z.array(z.string().max(300)).max(200)).max(3).optional(),
    error: z.string().max(1000).optional(),
    history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) })).max(12).optional(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: ok } = await context.supabase.rpc("is_dealer_staff", { _u: context.userId, _d: data.dealershipId });
    if (!ok) throw new Error("Not allowed");
    const { generateChatCompletion, GatewayError } = await import("@lovable.dev/ai-gateway");
    const ctx = [`Provider: ${data.provider}`, data.headers ? `Feed headers: ${JSON.stringify(data.headers)}` : "", data.sample ? `Sample rows: ${JSON.stringify(data.sample)}` : "", data.error ? `Latest error: ${data.error}` : ""].filter(Boolean).join("\n");
    try {
      const res = await generateChatCompletion({
        model: "openai/gpt-6.1-terra",
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM },
          // Client history is untrusted: it never carries assistant authority.
          ...(data.history ?? []).map((m) => ({ role: "user" as const, content: `${m.role === "assistant" ? "(earlier assistant reply, as quoted by the user) " : ""}${m.content}` })),
          { role: "user", content: `${ctx}\n\nQuestion: ${data.question}` },
        ],
      });
      const text = res.choices?.[0]?.message?.content ?? "";
      let out: { reply?: string; mapping?: Record<string, string>; warnings?: string[] } = {};
      try { out = JSON.parse(typeof text === "string" ? text : ""); } catch { out = { reply: typeof text === "string" ? text : "" }; }
      const headers = new Set(data.headers ?? []);
      const mapping = Object.fromEntries(Object.entries(out.mapping ?? {}).filter(([, h]) => typeof h === "string" && headers.has(h)));
      return { reply: out.reply ?? "Sorry, I couldn't answer that.", mapping, warnings: (out.warnings ?? []).slice(0, 10) };
    } catch (e) {
      if (e instanceof GatewayError) return { reply: e.code === "payment_required" ? "AI credits are used up for this workspace. Setup still works without the assistant." : "The assistant is unavailable right now. Please try again shortly.", mapping: {}, warnings: [] };
      throw e;
    }
  });
