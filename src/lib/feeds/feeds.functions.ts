import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { autoMapFeed, mappingToNames, missingRequired } from "./parse";
import { validateRows } from "@/lib/inventory/csv";
import { mappingFromNames } from "./parse";

const id = z.string().uuid();
type Ctx = { supabase: import("@supabase/supabase-js").SupabaseClient<import("@/integrations/supabase/types").Database>; userId: string };

async function requireManager(ctx: Ctx, sourceId: string) {
  const { data: source, error } = await ctx.supabase.from("feed_sources").select("*").eq("id", sourceId).maybeSingle();
  if (error || !source) throw new Error("Feed source not found");
  const { data: ok } = await ctx.supabase.rpc("has_dealership_role", { _user_id: ctx.userId, _dealership_id: source.dealership_id, _roles: ["owner", "sales_manager"] });
  const { data: admin } = await ctx.supabase.rpc("has_role", { _user_id: ctx.userId, _role: "platform_admin" });
  if (!ok && !admin) throw new Error("Only owners and sales managers can manage feeds");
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
    const { data: run } = await supabaseAdmin.from("feed_runs").insert({ source_id: source.id, dealership_id: source.dealership_id, trigger: "test" }).select("id").single();
    try {
      let text: string; let contentType = "";
      if (data.sample) text = data.sample;
      else { const { credential } = await loadCredential(supabaseAdmin, source.id); ({ text, contentType } = await fetchFeed(source, credential)); }
      const parsed = parseFeed(text, source.format as "auto", contentType);
      const saved = (source.mapping ?? {}) as Record<string, string>;
      const suggested = mappingToNames(autoMapFeed(parsed.headers), parsed.headers);
      const names = Object.keys(saved).length ? saved : suggested;
      const result = validateRows(parsed.rows, mappingFromNames(names, parsed.headers));
      // Diff preview against stored inventory (read as the user, so RLS applies).
      const { data: existing } = await context.supabase.from("vehicles").select("vin, stock_number, price, status").eq("dealership_id", source.dealership_id);
      const byVin = new Map((existing ?? []).filter(v => v.vin).map(v => [v.vin!, v]));
      const byStock = new Map((existing ?? []).filter(v => v.stock_number).map(v => [v.stock_number!, v]));
      let adds = 0, priceChanges = 0, same = 0;
      for (const r of result.valid) {
        const v = (r.data.vin && byVin.get(String(r.data.vin))) || (r.data.stock_number && byStock.get(String(r.data.stock_number)));
        if (!v) adds++; else if (r.data.price !== undefined && Number(r.data.price) !== Number(v.price)) priceChanges++; else same++;
      }
      const ok = !data.sample && missingRequired(names).length === 0 && result.valid.length > 0;
      await supabaseAdmin.from("feed_runs").update({ status: ok ? "succeeded" : data.sample ? "skipped" : "failed", detected_format: parsed.format, total_rows: parsed.rows.length, valid_rows: result.valid.length, error_rows: result.errors.length, error: ok || data.sample ? null : "Preview has no importable rows or no VIN/stock mapping", finished_at: new Date().toISOString() }).eq("id", run!.id);
      return { ok: true as const, format: parsed.format, recordPath: parsed.recordPath ?? null, headers: parsed.headers.slice(0, 200), sample: parsed.rows.slice(0, 8).map(r => r.slice(0, 200)), totalRows: parsed.rows.length, suggested, valid: result.valid.length, errors: result.errors.slice(0, 50), duplicates: result.duplicates.length, diff: { adds, priceChanges, same, notInFeed: Math.max(0, (existing?.length ?? 0) - (result.valid.length - adds)) }, fromSample: Boolean(data.sample) };
    } catch (e) {
      const message = (e instanceof Error ? e.message : String(e)).slice(0, 500);
      await supabaseAdmin.from("feed_runs").update({ status: "failed", error: message, diagnosis: diagnose(message), finished_at: new Date().toISOString() }).eq("id", run!.id);
      return { ok: false as const, error: message, diagnosis: diagnose(message) };
    }
  });

export const runFeedNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ sourceId: id }).parse(d))
  .handler(async ({ data, context }) => {
    const source = await requireManager(context, data.sourceId);
    if (source.status !== "active") throw new Error("Only approved, active feeds can run");
    if (source.transport !== "https_pull") throw new Error("Only scheduled HTTPS feeds can be run on demand");
    if (source.last_run_at && Date.now() - new Date(source.last_run_at).getTime() < 2 * 60_000) throw new Error("Please wait 2 minutes between runs");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { fetchFeed, loadCredential, ingest, diagnose } = await import("./ingest.server");
    try {
      const { credential } = await loadCredential(supabaseAdmin, source.id);
      return await ingest(supabaseAdmin, source, "manual", await fetchFeed(source, credential));
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      // fetch failures are recorded the same way as ingest failures
      return await ingest(supabaseAdmin, { ...source }, "manual", { text: "", contentType: "" }).then(() => ({ ok: false as const, error: message, diagnosis: diagnose(message) }));
    }
  });

const SYSTEM = `You are the DealerIQ inventory setup assistant for car dealership staff (not shoppers).
Help them connect an inventory feed from vAuto (Cox Automotive), CDK Global, Tekion or a custom provider.
Rules: never claim DealerIQ has a direct API partnership with any provider; we only support HTTPS CSV/JSON/XML pulls the dealer is authorized to use, and signed webhook pushes. SFTP is not available yet.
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
    const { data: ok } = await context.supabase.rpc("has_dealership_role", { _user_id: context.userId, _dealership_id: data.dealershipId, _roles: ["owner", "sales_manager", "inventory_staff"] });
    if (!ok) throw new Error("Not allowed");
    const { generateChatCompletion, GatewayError } = await import("@lovable.dev/ai-gateway");
    const ctx = [`Provider: ${data.provider}`, data.headers ? `Feed headers: ${JSON.stringify(data.headers)}` : "", data.sample ? `Sample rows: ${JSON.stringify(data.sample)}` : "", data.error ? `Latest error: ${data.error}` : ""].filter(Boolean).join("\n");
    try {
      const res = await generateChatCompletion({
        model: "openai/gpt-6.1-terra",
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM },
          ...(data.history ?? []),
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
