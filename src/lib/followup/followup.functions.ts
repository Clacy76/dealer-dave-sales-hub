import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { decideTouch, nextAllowed, isAllowedTime, planSchedule, renderTemplate, validateTemplate, PRESET_STEPS, TRIGGERS, type Channel, type Consent, type Hours, type Step } from "./engine";
import { FOLLOWUP_DISPATCH_ENABLED, requireReleaseGate } from "../release-gates";

type Ctx = { supabase: any; userId: string };
const uuid = z.string().uuid();
const CH = z.enum(["sms", "email", "phone"]);

async function roleOf(c: Ctx, dealershipId: string) {
  const { data: mgr } = await c.supabase.rpc("is_dealer_manager", { _u: c.userId, _d: dealershipId });
  if (mgr) return "manager" as const;
  const { data: mem } = await c.supabase.rpc("is_member", { _user_id: c.userId, _dealership_id: dealershipId });
  if (mem) return "rep" as const;
  throw new Error("No access to this dealership.");
}
async function requireManager(c: Ctx, d: string) { if ((await roleOf(c, d)) !== "manager") throw new Error("Only owners and sales managers can change Dave follow-up."); }
async function audit(c: Ctx, d: string, action: string, entity: string, entityId: string | null, details: object = {}) {
  await c.supabase.from("audit_events").insert({ dealership_id: d, actor_id: c.userId, action, entity, entity_id: entityId, details });
}
async function admin() { return (await import("@/integrations/supabase/client.server")).supabaseAdmin as any; }
function hoursOf(s: any): Hours { return { businessStart: s?.business_start ?? "09:00", businessEnd: s?.business_end ?? "19:00", quietStart: s?.quiet_start ?? "20:00", quietEnd: s?.quiet_end ?? "09:00" }; }

const DEFAULT_TEMPLATES: { name: string; channel: Channel; subject?: string; body: string }[] = [
  { name: "Quick hello (text)", channel: "sms", body: "Hi {first_name}, it's Dave with {dealer_name}. Thanks for checking out the {vehicle}. Any questions I can answer?" },
  { name: "Still interested? (email)", channel: "email", subject: "Your {vehicle} at {dealer_name}", body: "Hi {first_name},\n\nThanks for your interest in the {vehicle}. {rep_name} is happy to answer questions or set up a time to see it. Call us at {dealer_phone} or just reply.\n\n— Dave, {dealer_name}" },
  { name: "Call reminder (salesperson)", channel: "phone", body: "Call {first_name} about the {vehicle}. Be helpful; no payment or approval promises." },
];

export const followupOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ dealershipId: uuid }).parse(d))
  .handler(async ({ data, context }) => {
    const c = context as Ctx; const sb = c.supabase; const d = data.dealershipId;
    const role = await roleOf(c, d);
    const { providerStatus } = await import("./providers.server");
    const [dealer, settings, cadences, templates, touches, enrollments, requests, customers] = await Promise.all([
      sb.from("dealerships").select("name, timezone, phone").eq("id", d).single(),
      sb.from("followup_settings").select("*").eq("dealership_id", d).maybeSingle(),
      sb.from("followup_cadences").select("*").eq("dealership_id", d).order("created_at"),
      sb.from("followup_templates").select("*").eq("dealership_id", d).order("created_at"),
      sb.from("followup_touches").select("id, customer_id, enrollment_id, step_index, channel, scheduled_for, status, reason, attempts, body_preview, updated_at, customers(first_name, last_name)").eq("dealership_id", d).order("scheduled_for", { ascending: true }).limit(200),
      sb.from("followup_enrollments").select("id, customer_id, cadence_id, status, stop_reason, started_at, customers(first_name, last_name, assigned_to)").eq("dealership_id", d).order("started_at", { ascending: false }).limit(100),
      sb.from("followup_change_requests").select("id, customer_id, request, status, requested_by, created_at, customers(first_name, last_name)").eq("dealership_id", d).order("created_at", { ascending: false }).limit(50),
      sb.from("customers").select("id, first_name, last_name, email, phone, status, assigned_to").eq("dealership_id", d).not("status", "in", "(sold,lost)").order("created_at", { ascending: false }).limit(200),
    ]);
    return { role, dealer: dealer.data, settings: settings.data, cadences: cadences.data ?? [], templates: templates.data ?? [], touches: touches.data ?? [], enrollments: enrollments.data ?? [], requests: requests.data ?? [], customers: customers.data ?? [], providers: providerStatus() };
  });

export const seedFollowupPresets = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ dealershipId: uuid }).parse(d))
  .handler(async ({ data, context }) => {
    const c = context as Ctx; const d = data.dealershipId; await requireManager(c, d);
    await c.supabase.from("followup_settings").upsert({ dealership_id: d, updated_by: c.userId }, { onConflict: "dealership_id", ignoreDuplicates: true });
    const { data: existing } = await c.supabase.from("followup_templates").select("id, channel").eq("dealership_id", d);
    let tpl = existing ?? [];
    if (!tpl.length) {
      const { data: ins, error } = await c.supabase.from("followup_templates").insert(DEFAULT_TEMPLATES.map((t) => ({ ...t, dealership_id: d, created_by: c.userId, status: "draft" }))).select("id, channel");
      if (error) throw new Error(error.message); tpl = ins;
    }
    const byCh = (ch: Channel) => tpl.find((t: any) => t.channel === ch)?.id ?? null;
    const rows = TRIGGERS.map((t) => ({ dealership_id: d, trigger_kind: t.kind, name: t.label, active: false, updated_by: c.userId, steps: PRESET_STEPS[t.kind].map((s) => ({ ...s, templateId: byCh(s.channel) })) }));
    const { error } = await c.supabase.from("followup_cadences").upsert(rows, { onConflict: "dealership_id,trigger_kind", ignoreDuplicates: true });
    if (error) throw new Error(error.message);
    await audit(c, d, "followup.presets_created", "dealership", d);
    return { ok: true };
  });

export const saveFollowupSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ dealershipId: uuid, business_start: z.string().regex(/^\d\d:\d\d/), business_end: z.string().regex(/^\d\d:\d\d/), quiet_start: z.string().regex(/^\d\d:\d\d/), quiet_end: z.string().regex(/^\d\d:\d\d/), max_touches_per_week: z.number().int().min(1).max(14), paused: z.boolean(), reps_can_pause: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const c = context as Ctx; const { dealershipId: d, ...rest } = data; await requireManager(c, d);
    // Guard: must leave at least one contact window.
    nextAllowed(new Date(), "UTC", { businessStart: rest.business_start, businessEnd: rest.business_end, quietStart: rest.quiet_start, quietEnd: rest.quiet_end });
    const { error } = await c.supabase.from("followup_settings").upsert({ dealership_id: d, ...rest, updated_by: c.userId, updated_at: new Date().toISOString() });
    if (error) throw new Error(error.message);
    await audit(c, d, rest.paused ? "followup.paused" : "followup.settings_saved", "dealership", d, rest);
    return { ok: true };
  });

const StepZ = z.object({ offsetMinutes: z.number().int().min(0).max(365 * 1440), channel: CH, templateId: uuid.nullable().optional() });
export const saveCadence = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ dealershipId: uuid, id: uuid, active: z.boolean(), steps: z.array(StepZ).min(1).max(12) }).parse(d))
  .handler(async ({ data, context }) => {
    const c = context as Ctx; await requireManager(c, data.dealershipId);
    const steps = [...data.steps].sort((a, b) => a.offsetMinutes - b.offsetMinutes);
    const { error } = await c.supabase.from("followup_cadences").update({ active: data.active, steps, updated_by: c.userId, updated_at: new Date().toISOString() }).eq("id", data.id).eq("dealership_id", data.dealershipId);
    if (error) throw new Error(error.message);
    await audit(c, data.dealershipId, "followup.cadence_saved", "followup_cadence", data.id, { active: data.active, steps: steps.length });
    return { ok: true };
  });

export const saveTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ dealershipId: uuid, id: uuid.optional(), name: z.string().min(1).max(120), channel: CH, subject: z.string().max(200).nullable().optional(), body: z.string().min(1).max(1600), approve: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const c = context as Ctx; const d = data.dealershipId; await requireManager(c, d);
    const errs = validateTemplate(`${data.subject ?? ""} ${data.body}`);
    if (errs.length) throw new Error(errs.join(" "));
    const row = { name: data.name, channel: data.channel, subject: data.subject ?? null, body: data.body, status: data.approve ? "approved" : "draft" };
    const q = data.id ? c.supabase.from("followup_templates").update(row).eq("id", data.id).eq("dealership_id", d).select("id").single()
      : c.supabase.from("followup_templates").insert({ ...row, dealership_id: d, created_by: c.userId }).select("id").single();
    const { data: t, error } = await q; if (error) throw new Error(error.message);
    await audit(c, d, data.approve ? "followup.template_approved" : "followup.template_saved", "followup_template", t.id);
    return { ok: true };
  });

export const recordConsent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ dealershipId: uuid, customerId: uuid, channel: CH, granted: z.boolean(), source: z.string().min(3).max(300) }).parse(d))
  .handler(async ({ data, context }) => {
    const c = context as Ctx;
    const { error } = await c.supabase.from("followup_consents").insert({ dealership_id: data.dealershipId, customer_id: data.customerId, channel: data.channel, status: data.granted ? "granted" : "revoked", source: data.source, recorded_by: c.userId });
    if (error) throw new Error("You can only record consent for customers you can see.");
    await audit(c, data.dealershipId, data.granted ? "followup.consent_granted" : "followup.consent_revoked", "customer", data.customerId, { channel: data.channel, source: data.source });
    if (!data.granted) { const a = await admin(); await a.rpc("followup_stop_customer", { _customer: data.customerId, _reason: "opted_out" }); }
    return { ok: true };
  });

export const enrollCustomer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ dealershipId: uuid, customerId: uuid, cadenceId: uuid }).parse(d))
  .handler(async ({ data, context }) => {
    const c = context as Ctx; const d = data.dealershipId; await requireManager(c, d);
    const sb = c.supabase;
    const [{ data: cust }, { data: cad }, { data: dealer }, { data: s }] = await Promise.all([
      sb.from("customers").select("id, status").eq("id", data.customerId).eq("dealership_id", d).maybeSingle(),
      sb.from("followup_cadences").select("id, active, steps, name").eq("id", data.cadenceId).eq("dealership_id", d).maybeSingle(),
      sb.from("dealerships").select("timezone").eq("id", d).single(),
      sb.from("followup_settings").select("*").eq("dealership_id", d).maybeSingle(),
    ]);
    if (!cust || !cad) throw new Error("Customer or cadence not found in this dealership.");
    if (!cad.active) throw new Error("Turn this cadence on before enrolling customers.");
    if (cust.status === "sold" || cust.status === "lost") throw new Error("This lead is closed.");
    const a = await admin();
    const { data: enr, error } = await a.from("followup_enrollments").insert({ dealership_id: d, customer_id: cust.id, cadence_id: cad.id, created_by: c.userId }).select("id, started_at").single();
    if (error) throw new Error(error.code === "23505" ? "This customer is already in that follow-up." : error.message);
    const plan = planSchedule(new Date(enr.started_at), cad.steps as Step[], dealer.timezone, hoursOf(s));
    const { error: e2 } = await a.from("followup_touches").insert(plan.map((p) => ({ dealership_id: d, enrollment_id: enr.id, customer_id: cust.id, step_index: p.stepIndex, channel: p.channel, template_id: p.templateId, scheduled_for: p.scheduledFor.toISOString(), idempotency_key: `${enr.id}:${p.stepIndex}` })));
    if (e2) throw new Error(e2.message);
    await audit(c, d, "followup.enrolled", "customer", cust.id, { cadence: cad.name, touches: plan.length });
    return { ok: true, touches: plan.length };
  });

export const setEnrollmentStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ dealershipId: uuid, enrollmentId: uuid, status: z.enum(["active", "paused", "stopped"]) }).parse(d))
  .handler(async ({ data, context }) => {
    const c = context as Ctx; const d = data.dealershipId; const role = await roleOf(c, d);
    // RLS read proves the caller can see this customer's enrollment.
    const { data: e } = await c.supabase.from("followup_enrollments").select("id, customer_id, status, customers(assigned_to)").eq("id", data.enrollmentId).eq("dealership_id", d).maybeSingle();
    if (!e || !["active", "paused"].includes(e.status)) throw new Error("Follow-up not found or already ended.");
    if (role !== "manager") {
      const { data: s } = await c.supabase.from("followup_settings").select("reps_can_pause").eq("dealership_id", d).maybeSingle();
      if (data.status === "stopped" || !(s?.reps_can_pause ?? true) || e.customers?.assigned_to !== c.userId) throw new Error("Ask your manager to change this follow-up.");
    }
    const a = await admin();
    if (data.status === "stopped") await a.rpc("followup_stop_customer", { _customer: e.customer_id, _reason: role === "manager" ? "manager_stopped" : "rep_stopped" });
    else await a.from("followup_enrollments").update({ status: data.status, updated_at: new Date().toISOString() }).eq("id", e.id);
    await audit(c, d, `followup.${data.status === "active" ? "resumed" : data.status}`, "customer", e.customer_id, { by: role });
    return { ok: true };
  });

export const overrideTouch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ dealershipId: uuid, touchId: uuid, action: z.enum(["skip", "reschedule"]), scheduledFor: z.string().datetime().optional(), channel: CH.optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const c = context as Ctx; const d = data.dealershipId; await requireManager(c, d);
    const { data: t } = await c.supabase.from("followup_touches").select("id, status, customer_id").eq("id", data.touchId).eq("dealership_id", d).maybeSingle();
    if (!t || !["scheduled", "held"].includes(t.status)) throw new Error("Only upcoming touches can be changed.");
    const a = await admin();
    const patch = data.action === "skip" ? { status: "skipped", reason: "manager_skipped" } : { status: "scheduled", reason: null, scheduled_for: data.scheduledFor, ...(data.channel ? { channel: data.channel } : {}) };
    await a.from("followup_touches").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", t.id).in("status", ["scheduled", "held"]);
    await audit(c, d, `followup.touch_${data.action}`, "customer", t.customer_id, { touch: t.id, ...patch });
    return { ok: true };
  });

export const requestFollowupChange = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ dealershipId: uuid, customerId: uuid, request: z.string().min(3).max(500) }).parse(d))
  .handler(async ({ data, context }) => {
    const c = context as Ctx;
    const { error } = await c.supabase.from("followup_change_requests").insert({ dealership_id: data.dealershipId, customer_id: data.customerId, requested_by: c.userId, request: data.request });
    if (error) throw new Error("You can only request changes for your own customers.");
    await audit(c, data.dealershipId, "followup.change_requested", "customer", data.customerId);
    return { ok: true };
  });

export const resolveChangeRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ dealershipId: uuid, id: uuid, status: z.enum(["done", "declined"]) }).parse(d))
  .handler(async ({ data, context }) => {
    const c = context as Ctx; await requireManager(c, data.dealershipId);
    await c.supabase.from("followup_change_requests").update({ status: data.status, resolved_by: c.userId }).eq("id", data.id).eq("dealership_id", data.dealershipId);
    await audit(c, data.dealershipId, `followup.request_${data.status}`, "followup_change_request", data.id);
    return { ok: true };
  });

/** Paused until the exclusive lease/task RPC migration passes isolated database tests. */
export const runDueTouches = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ dealershipId: uuid }).parse(d))
  .handler(async ({ data, context }) => {
    const c = context as Ctx; const d = data.dealershipId; await requireManager(c, d);
    return processDue(d, c.userId);
  });

export async function processDue(_d: string, _actor: string | null) {
  requireReleaseGate(FOLLOWUP_DISPATCH_ENABLED, "Follow-up dispatch");
  // No legacy read/update/insert path remains. Lease adapter + proposed SQL must be
  // integrated only after isolated compliance and concurrency verification.
  throw new Error("Exclusive dispatch is not configured; no tasks or messages processed.");
}

export const leadFollowup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ customerId: uuid }).parse(d))
  .handler(async ({ data, context }) => {
    const sb = (context as Ctx).supabase;
    const [enr, touches, consents, lastDave] = await Promise.all([
      sb.from("followup_enrollments").select("id, status, stop_reason, started_at, followup_cadences(name)").eq("customer_id", data.customerId).order("started_at", { ascending: false }),
      sb.from("followup_touches").select("id, channel, scheduled_for, status, reason, body_preview, step_index").eq("customer_id", data.customerId).order("scheduled_for"),
      sb.from("followup_consents").select("channel, status, source, created_at").eq("customer_id", data.customerId).order("created_at", { ascending: false }),
      sb.from("conversation_messages").select("body, created_at, conversations!inner(customer_id)").eq("conversations.customer_id", data.customerId).eq("kind", "dave").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    const latest: Record<string, string> = {};
    for (const c of consents.data ?? []) latest[c.channel] ??= c.status;
    return { enrollments: enr.data ?? [], touches: touches.data ?? [], consent: latest, consentLog: consents.data ?? [], lastDave: lastDave.data };
  });
