import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { setupSchema, authorizationText, providerRequest, storageProvider, ONBOARDING_VERSION, activationReadiness } from "./workflow";
import { LIVE_FEED_INGESTION_ENABLED } from "@/lib/release-gates";

export const onboardingStatus = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ dealershipId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc("has_dealership_role", { _user_id: context.userId, _dealership_id: data.dealershipId, _roles: ["owner", "sales_manager", "inventory_staff"] });
    if (!allowed) throw new Error("Dealership inventory access required");
    const { data: dealer, error } = await context.supabase.from("dealerships").select("id,name").eq("id", data.dealershipId).single();
    if (error || !dealer) throw new Error("Dealership not found");
    const { data: sources, error: sourceError } = await context.supabase.from("feed_sources").select("id,name,status,last_success_at,last_error,consecutive_failures").eq("dealership_id", dealer.id);
    const { data: imports, error: importError } = await context.supabase.from("inventory_imports").select("id,status,valid_rows,created_at").eq("dealership_id", dealer.id).order("created_at", { ascending: false }).limit(20);
    const { data: events, error: eventError } = await context.supabase.from("audit_events").select("id,details,created_at").eq("dealership_id", dealer.id).eq("action", "onboarding.setup_prepared").order("created_at", { ascending: false }).limit(10);
    if (sourceError || importError || eventError) throw new Error("Setup status could not be read");
    const validImportedRows = (imports ?? []).filter(i => i.status === "committed").reduce((n, i) => n + (i.valid_rows ?? 0), 0);
    return { dealer, sources: sources ?? [], imports: imports ?? [], events: events ?? [], readiness: activationReadiness({ validImportedRows, signedAuthorization: false, providerApproved: false, egressVerified: false, ingestionEnabled: LIVE_FEED_INGESTION_ENABLED }) };
  });

export const prepareOnboarding = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => setupSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { data: owner } = await context.supabase.rpc("has_dealership_role", { _user_id: context.userId, _dealership_id: data.dealershipId, _roles: ["owner"] });
    if (!owner) throw new Error("Only this dealership's owner can prepare authorization");
    const email = typeof context.claims.email === "string" ? context.claims.email : "";
    if (email.toLowerCase() !== data.signerEmail.toLowerCase()) throw new Error("Use your verified account email for the setup acknowledgement");
    const { data: dealer, error } = await context.supabase.from("dealerships").select("name").eq("id", data.dealershipId).single();
    if (error || !dealer) throw new Error("Dealership not found");
    const authorization = authorizationText(dealer.name, data);
    const request = providerRequest(dealer.name, data);
    const encoded = new TextEncoder().encode(JSON.stringify({ version: ONBOARDING_VERSION, data, authorization }));
    const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", encoded))].map(b => b.toString(16).padStart(2, "0")).join("");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Append evidence only after owner/email checks. No activation, signature or submission is asserted.
    const { data: evidence, error: evidenceError } = await supabaseAdmin.from("audit_events").insert({ dealership_id: data.dealershipId, actor_id: context.userId, action: "onboarding.setup_prepared", entity: "dealership", entity_id: data.dealershipId, details: { version: ONBOARDING_VERSION, setup: data, authorization, request, sha256: hash, signature_status: "unsigned_draft", submission_status: "not_submitted", storage_provider: storageProvider(data.provider) } }).select("id,created_at").single();
    if (evidenceError || !evidence) throw new Error("Could not save setup evidence; nothing was submitted");
    return { ...evidence, authorization, request, sha256: hash, status: "unsigned_draft" as const };
  });

export const feedHealthOverview = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { error } = await context.supabase.rpc("platform_require_admin");
    if (error) throw new Error("Verified platform administrator and two-step verification required");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error: loadError } = await supabaseAdmin.from("feed_sources").select("id,dealership_id,name,status,last_success_at,consecutive_failures,dealerships(name)").order("created_at", { ascending: false }).limit(200);
    if (loadError) throw new Error("Feed health is unavailable");
    return { sources: data ?? [], ingestionEnabled: LIVE_FEED_INGESTION_ENABLED, limit: 200 };
  });