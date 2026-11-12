import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { advance, baseReply, defaultConfig, nextAction, openSlots, safeRewrite, validateConfig, STAGE_LABEL, type AgentConfig, type State, type StageKey, type VehicleFacts } from "./road";
import { planSchedule, type Step } from "@/lib/followup/engine";
import { LANG_CODES, langOf, safeTranslate, TRANSLATION_NOTICE, type LangCode } from "./languages";

type Ctx = { supabase: any; userId: string };
const uuid = z.string().uuid();
async function requireManager(c: Ctx, d: string) {
  const { data } = await c.supabase.rpc("is_dealer_manager", { _u: c.userId, _d: d });
  if (!data) throw new Error("Only owners and sales managers can configure Dave.");
}
async function admin() { return (await import("@/integrations/supabase/client.server")).supabaseAdmin as any; }
async function audit(c: Ctx, d: string, action: string, entity: string, id: string | null, details: object = {}) {
  await c.supabase.from("audit_events").insert({ dealership_id: d, actor_id: c.userId, action, entity, entity_id: id, details });
}

const StageZ = z.object({ key: z.enum(["greet", "discovery", "vehicle", "trade", "payment", "objections", "test_drive", "contact", "handoff"]), enabled: z.boolean(), template: z.string().min(1).max(600), templateEs: z.string().max(600).optional() });
const ConfigZ = z.object({
  displayName: z.string().min(1).max(40), greeting: z.string().max(300), tone: z.enum(["friendly", "professional", "energetic", "calm"]),
  length: z.enum(["short", "medium", "detailed"]), language: z.enum(LANG_CODES), bilingual: z.boolean(), voiceId: z.string().max(60).nullable(),
  disclosure: z.string().min(10).max(300), stages: z.array(StageZ).min(3).max(9),
  languages: z.array(z.enum(LANG_CODES)).min(1).max(11).optional(), greetings: z.record(z.enum(LANG_CODES), z.string().max(300)).optional(),
  agingThresholdDays: z.number().int().min(1).max(730).optional(),
  wantedVehicles:z.array(z.object({id:z.string().min(1).max(80),make:z.string().trim().min(1).max(60),model:z.string().trim().max(60),minYear:z.number().int().min(1900).max(2100),maxYear:z.number().int().min(1900).max(2100),maxMileage:z.number().int().min(0).max(2000000).nullable(),active:z.boolean(),reason:z.string().max(200)})).max(30).optional(),
});

export const studioOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ dealershipId: uuid }).parse(d))
  .handler(async ({ data, context }) => {
    const c = context as Ctx; const d = data.dealershipId; await requireManager(c, d);
    const { voiceConfigured, APPROVED_VOICES } = await import("./voice.server");
    const [dealer, versions, vehicles, sessions, cadence] = await Promise.all([
      c.supabase.from("dealerships").select("name").eq("id", d).single(),
      c.supabase.from("dave_agent_versions").select("id, version, state, config, note, created_at, published_at").eq("dealership_id", d).order("version", { ascending: false }),
      c.supabase.from("vehicles").select("id, year, make, model, trim_level, stock_number, public_token").eq("dealership_id", d).neq("status", "sold").order("created_at", { ascending: false }).limit(100),
      c.supabase.from("dave_sessions").select("id, mode, stage, stage_completed, declined, handed_off_at, created_at, facts").eq("dealership_id", d).order("created_at", { ascending: false }).limit(500),
      c.supabase.from("followup_cadences").select("active, name").eq("dealership_id", d).eq("trigger_kind", "new_qr_lead").maybeSingle(),
    ]);
    const funnel: Record<string, number> = {};
    for (const s of sessions.data ?? []) for (const k of Object.keys(s.stage_completed ?? {})) funnel[k] = (funnel[k] ?? 0) + 1;
    return {
      dealerName: dealer.data?.name ?? "", versions: versions.data ?? [], vehicles: vehicles.data ?? [], sessions: (sessions.data ?? []).slice(0, 20),
      funnel, totalSessions: (sessions.data ?? []).length, handoffs: (sessions.data ?? []).filter((s: any) => s.handed_off_at).length,
      voice: { configured: voiceConfigured(), voices: voiceConfigured() ? APPROVED_VOICES : [] }, followupCadence: cadence.data ?? null,
      defaults: defaultConfig(dealer.data?.name),
    };
  });

export const saveDaveDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ dealershipId: uuid, config: ConfigZ, note: z.string().max(300).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const c = context as Ctx; const d = data.dealershipId; await requireManager(c, d);
    const errs = validateConfig(data.config as AgentConfig); if (errs.length) throw new Error(errs.join(" "));
    const a = await admin();
    const { data: draft } = await a.from("dave_agent_versions").select("id, version").eq("dealership_id", d).eq("state", "draft").order("version", { ascending: false }).limit(1).maybeSingle();
    let id: string; let version: number;
    if (draft) { await a.from("dave_agent_versions").update({ config: data.config, note: data.note ?? null }).eq("id", draft.id); id = draft.id; version = draft.version; }
    else {
      const { data: last } = await a.from("dave_agent_versions").select("version").eq("dealership_id", d).order("version", { ascending: false }).limit(1).maybeSingle();
      version = (last?.version ?? 0) + 1;
      const { data: ins, error } = await a.from("dave_agent_versions").insert({ dealership_id: d, version, config: data.config, note: data.note ?? null, created_by: c.userId }).select("id").single();
      if (error) throw new Error(error.message); id = ins.id;
    }
    await audit(c, d, "dave.draft_saved", "dave_agent_version", id, { version });
    return { id, version };
  });

/** Publishing archives the current live version; publishing an archived version is a rollback. */
export const publishDaveVersion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ dealershipId: uuid, versionId: uuid }).parse(d))
  .handler(async ({ data, context }) => {
    const c = context as Ctx; const d = data.dealershipId; await requireManager(c, d);
    const a = await admin();
    const { data: v } = await a.from("dave_agent_versions").select("id, version, state, config").eq("id", data.versionId).eq("dealership_id", d).maybeSingle();
    if (!v) throw new Error("Version not found.");
    const errs = validateConfig(v.config); if (errs.length) throw new Error(errs.join(" "));
    await a.from("dave_agent_versions").update({ state: "archived" }).eq("dealership_id", d).eq("state", "published");
    await a.from("dave_agent_versions").update({ state: "published", published_at: new Date().toISOString(), published_by: c.userId }).eq("id", v.id);
    await audit(c, d, v.state === "archived" ? "dave.rolled_back" : "dave.published", "dave_agent_version", v.id, { version: v.version });
    return { ok: true };
  });

export const previewVoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ dealershipId: uuid, voiceId: z.string(), text: z.string().min(1).max(300) }).parse(d))
  .handler(async ({ data, context }) => {
    await requireManager(context as Ctx, data.dealershipId);
    const { synthesize } = await import("./voice.server");
    return { audio: await synthesize(data.voiceId, data.text) };
  });

async function vehicleFacts(a: any, d: string, vehicleId: string | null): Promise<VehicleFacts | null> {
  if (!vehicleId) return null;
  const { data: v } = await a.from("vehicles").select("year, make, model, trim_level, vin, stock_number, mileage, price, exterior_color, engine, drivetrain, specs_verified, public_visible").eq("id", vehicleId).eq("dealership_id", d).maybeSingle();
  if (!v) return null;
  return { title: [v.year, v.make, v.model].filter(Boolean).join(" ") || "this vehicle", trim: v.trim_level, vin: v.vin, stock: v.stock_number, mileage: v.mileage, price: v.public_visible ? v.price : null, color: v.exterior_color, engine: v.engine, drivetrain: v.drivetrain, verified: !!v.specs_verified };
}

async function polish(cfg: AgentConfig, base: string, customer: string, lang: LangCode, names: string[] = []): Promise<{ text: string; translated: boolean }> {
  const L = langOf(lang); const translate = lang !== "en" && lang !== "es";
  const src = translate ? base : base;
  try {
    const { generateChatCompletion } = await import("@lovable.dev/ai-gateway");
    const res = await generateChatCompletion({
      model: "openai/gpt-6.1-terra",
      messages: [
        { role: "system", content: translate
          ? `Translate a car-dealership assistant's reply into ${L.english}${lang === "yue" ? " (written Cantonese, Traditional characters)" : lang === "zh-CN" ? " (Simplified Chinese)" : lang === "pa" ? " (Gurmukhi script)" : ""}, ${cfg.tone} tone. Keep every number, price, VIN, stock number, brand, model, trim and dealership name EXACTLY as written in Latin letters and Western digits. Do not add facts, numbers, rates, approvals, trade values, availability or bookings. Do not invent finance or legal terms. Keep the AI disclosure. Output only the translation.`
          : `You rewrite a car-dealership assistant's reply in a ${cfg.tone} tone, ${cfg.length === "short" ? "1-2 sentences" : cfg.length === "medium" ? "2-3 sentences" : "up to 4 sentences"}, in ${lang === "es" ? "Spanish" : "English"}. Keep every fact and number exactly; add NO new facts, numbers, prices, rates, approvals, trade values, availability or appointment confirmations. Keep the AI disclosure sentence if present. Output only the reply.` },
        { role: "user", content: translate ? src : `Customer said: ${customer}\nReply to rewrite: ${base}` },
      ],
    });
    const t = res.choices?.[0]?.message?.content; const out = typeof t === "string" ? t : null;
    if (translate) { const ok = safeTranslate(base, out, names); return ok ? { text: ok, translated: true } : { text: base, translated: false }; }
    return { text: safeRewrite(base, out, customer), translated: false };
  } catch { return { text: base, translated: false }; }
}

/** English translation of the customer's words for the salesperson; null if it can't be produced safely. */
async function toEnglish(text: string): Promise<string | null> {
  try {
    const { generateChatCompletion } = await import("@lovable.dev/ai-gateway");
    const res = await generateChatCompletion({ model: "openai/gpt-6.1-terra", messages: [
      { role: "system", content: "Translate this car-dealership chat transcript into English for a salesperson. Keep speaker labels, every number, name, brand and model exactly. Translate faithfully; do not summarize away details, add facts, or guess unclear words (mark them [unclear]). Output only the translation." },
      { role: "user", content: text.slice(0, 6000) } ] });
    const t = res.choices?.[0]?.message?.content; return typeof t === "string" && t.trim() ? t.trim() : null;
  } catch { return null; }
}

async function loadCfg(a: any, d: string, versionId: string | null): Promise<AgentConfig> {
  if (versionId) { const { data } = await a.from("dave_agent_versions").select("config").eq("id", versionId).eq("dealership_id", d).maybeSingle(); if (!data) throw new Error("Agent version not found"); return data.config; }
  const { data: dl } = await a.from("dealerships").select("name").eq("id", d).single();
  return defaultConfig(dl?.name);
}

export const startDaveSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ dealershipId: uuid, vehicleId: uuid.nullable(), versionId: uuid.nullable(), language: z.enum(LANG_CODES).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const c = context as Ctx; const d = data.dealershipId; await requireManager(c, d);
    const a = await admin();
    const cfg = await loadCfg(a, d, data.versionId);
    const { data: dl } = await a.from("dealerships").select("name").eq("id", d).single();
    const vf = await vehicleFacts(a, d, data.vehicleId);
    const lang = data.language ?? cfg.language;
    const st: State = { stage: "greet", language: lang, languageSource: data.language ? "customer" : "default", facts: {}, declined: [], completed: {} };
    const base = baseReply(cfg, st, { dealer: dl.name, vehicle: vf, slots: "" }, true) + (lang === "en" ? "" : ` ${TRANSLATION_NOTICE}`);
    const r = lang === "en" || lang === "es" ? { text: base, translated: false } : await polish(cfg, base, "", lang, protectedNames(dl.name, vf));
    const { data: s, error } = await a.from("dave_sessions").insert({ dealership_id: d, agent_version_id: data.versionId, vehicle_id: data.vehicleId, mode: "sandbox", stage: "greet", language: lang, language_source: st.languageSource, created_by: c.userId, next_action: "Waiting for customer" }).select("id").single();
    if (error) throw new Error(error.message);
    await a.from("dave_session_messages").insert({ session_id: s.id, dealership_id: d, role: "dave", body: r.text, stage: "greet", language: r.translated || lang === "en" || lang === "es" ? lang : "en", ai_translated: r.translated });
    await audit(c, d, "dave.sandbox_started", "dave_session", s.id);
    return { sessionId: s.id };
  });

export const daveSessionView = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ sessionId: uuid }).parse(d))
  .handler(async ({ data, context }) => {
    const sb = (context as Ctx).supabase;
    const [s, m] = await Promise.all([
      sb.from("dave_sessions").select("*").eq("id", data.sessionId).maybeSingle(),
      sb.from("dave_session_messages").select("id, role, body, stage, created_at, language, ai_translated").eq("session_id", data.sessionId).order("created_at"),
    ]);
    if (!s.data) throw new Error("Session not found.");
    return { session: s.data, messages: m.data ?? [] };
  });

/** Customer's manual language choice for this conversation; it overrides auto-detection. */
export const setDaveLanguage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ sessionId: uuid, language: z.enum(LANG_CODES) }).parse(d))
  .handler(async ({ data, context }) => {
    const c = context as Ctx;
    const { data: sess } = await c.supabase.from("dave_sessions").select("id, dealership_id").eq("id", data.sessionId).maybeSingle();
    if (!sess) throw new Error("Session not found.");
    await requireManager(c, sess.dealership_id);
    const a = await admin();
    await a.from("dave_sessions").update({ language: data.language, language_source: "customer", updated_at: new Date().toISOString() }).eq("id", sess.id);
    await audit(c, sess.dealership_id, "dave.language_set", "dave_session", sess.id, { language: data.language });
    return { ok: true };
  });

function protectedNames(dealer: string, vf: VehicleFacts | null): string[] {
  return [dealer, ...(vf ? vf.title.split(" ").filter((w) => /[A-Za-z]/.test(w)) : []), ...(vf?.trim ? [vf.trim] : [])].filter(Boolean);
}

export const daveTurn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ sessionId: uuid, message: z.string().min(1).max(1000), createTestLead: z.boolean().default(true) }).parse(d))
  .handler(async ({ data, context }) => {
    const c = context as Ctx;
    const { data: sess } = await c.supabase.from("dave_sessions").select("*").eq("id", data.sessionId).maybeSingle(); // RLS
    if (!sess) throw new Error("Session not found.");
    const d = sess.dealership_id; await requireManager(c, d);
    if (sess.handed_off_at) throw new Error("This conversation was handed to a salesperson. Start a new test.");
    const a = await admin();
    const cfg = await loadCfg(a, d, sess.agent_version_id);
    const [{ data: dl }, { data: loc }] = await Promise.all([
      a.from("dealerships").select("name, timezone").eq("id", d).single(),
      a.from("locations").select("business_hours, timezone").eq("dealership_id", d).limit(1).maybeSingle(),
    ]);
    const vf = await vehicleFacts(a, d, sess.vehicle_id);
    const prev: State = { stage: sess.stage, language: sess.language, languageSource: sess.language_source, facts: sess.facts, declined: sess.declined, completed: sess.stage_completed };
    const st = advance(cfg, prev, data.message);
    const { detectLanguage } = await import("./languages");
    await a.from("dave_session_messages").insert({ session_id: sess.id, dealership_id: d, role: "customer", body: data.message, stage: sess.stage, language: detectLanguage(data.message).code });
    const slots = loc ? openSlots(loc.business_hours, new Date(), loc.timezone ?? dl.timezone) : "";
    const switched = st.language !== prev.language;
    const base = baseReply(cfg, st, { dealer: dl.name, vehicle: vf, slots }, false) + (switched && st.language !== "en" ? ` ${TRANSLATION_NOTICE}` : "");
    const pol = await polish(cfg, base, data.message, st.language, protectedNames(dl.name, vf));
    let reply = pol.text;
    let handoff: null | { customerId: string | null; conversationId: string | null; enrolled: boolean } = null;
    if (st.stage === "handoff") {
      st.completed.handoff = new Date().toISOString();
      handoff = data.createTestLead ? await doHandoff(a, c, sess, st, vf, data.message, reply) : { customerId: null, conversationId: null, enrolled: false };
      if (!handoff.customerId && data.createTestLead) reply += st.language === "es" ? " (Un vendedor puede atenderle en el concesionario.)" : "";
    }
    const action = nextAction(st);
    await a.from("dave_session_messages").insert({ session_id: sess.id, dealership_id: d, role: "dave", body: reply, stage: st.stage, language: pol.translated || st.language === "en" || st.language === "es" ? st.language : "en", ai_translated: pol.translated });
    await a.from("dave_sessions").update({ stage: st.stage, language: st.language, language_source: st.languageSource ?? sess.language_source, facts: st.facts, declined: st.declined, stage_completed: st.completed, next_action: action, updated_at: new Date().toISOString(),
      ...(handoff ? { handed_off_at: new Date().toISOString(), customer_id: handoff.customerId, conversation_id: handoff.conversationId } : {}) }).eq("id", sess.id);
    await audit(c, d, "dave.turn", "dave_session", sess.id, { stage: st.stage, reason: st.reason });
    return { reply, stage: st.stage, reason: st.reason, handoff, language: st.language, translated: pol.translated, fellBackToEnglish: st.language !== "en" && st.language !== "es" && !pol.translated };
  });

/** Creates a clearly-labelled TEST lead + conversation with the full transcript, then requests a salesperson handoff through the normal trigger. */
async function doHandoff(a: any, c: Ctx, sess: any, st: State, vf: VehicleFacts | null, lastCustomer: string, lastDave: string) {
  const d = sess.dealership_id; const f = st.facts;
  const { data: cust, error } = await a.from("customers").insert({
    dealership_id: d, first_name: `[TEST] ${f.firstName ?? "Dave sandbox"}`.slice(0, 80), phone: f.phone ?? null, email: f.email ?? null,
    source: "dave", status: f.testDrive?.wanted ? "appointment" : "new", vehicle_id: sess.vehicle_id, created_by: c.userId,
    contact_consent_at: f.contactConsent ? new Date().toISOString() : null, preferred_language: f.contactConsent ? st.language : null,
  }).select("id").single();
  if (error) return { customerId: null, conversationId: null, enrolled: false };
  if (f.contactConsent) {
    const rows = (["sms", "email"] as const).filter((ch) => (ch === "sms" ? f.phone : f.email)).map((ch) => ({ dealership_id: d, customer_id: cust.id, channel: ch, status: "granted", source: `Said yes in Dave chat (sandbox session ${sess.id.slice(0, 8)})` }));
    if (rows.length) await a.from("followup_consents").insert(rows);
  }
  const { data: conv } = await a.from("conversations").insert({ dealership_id: d, customer_id: cust.id, channel: "web_chat", handler: "dave", created_by: c.userId }).select("id").single();
  if (!conv) return { customerId: cust.id, conversationId: null, enrolled: false };
  const { data: msgs } = await a.from("dave_session_messages").select("role, body, created_at").eq("session_id", sess.id).order("created_at");
  const transcript = [...(msgs ?? []), { role: "customer", body: lastCustomer }, { role: "dave", body: lastDave }];
  await a.from("conversation_messages").insert(transcript.map((m: any) => ({ dealership_id: d, conversation_id: conv.id, kind: m.role === "dave" ? "dave" : "customer", body: m.body })));
  const t = f.trade;
  const summary = [
    `Dave summary (sandbox). Vehicle: ${vf?.title ?? "not identified"}.`,
    f.needs ? `Needs: ${f.needs}.` : null,
    t ? `Trade (customer-stated, not appraised): ${[t.year, t.make, t.model].filter(Boolean).join(" ")}${t.mileage ? `, ${t.mileage.toLocaleString()} mi` : ""}${t.payoff ? `, payoff ~$${t.payoff.toLocaleString()}` : ""}.` : st.declined.includes("trade") ? "Trade: declined." : null,
    f.payment ? `Prefers: ${f.payment}.` : null,
    f.testDrive?.wanted ? `Test drive requested${f.testDrive.when ? ` (${f.testDrive.when})` : ""} — NOT booked; confirm with customer.` : null,
    f.objection ? `Concern: ${f.objection}.` : null,
    `Contact consent: ${f.contactConsent ? "yes" : "no"}.`,
    `Skipped/declined: ${st.declined.map((k) => STAGE_LABEL[k as StageKey]).join(", ") || "none"}.`,
  ].filter(Boolean).join(" ");
  await a.from("conversation_messages").insert({ dealership_id: d, conversation_id: conv.id, kind: "note", body: summary.slice(0, 3900) });
  const nonEnglish = st.language !== "en" || transcript.some((m: any) => /[^\x00-\x7F]/.test(m.body));
  if (nonEnglish) {
    const english = await toEnglish(transcript.map((m: any) => `${m.role === "dave" ? "Dave" : "Customer"}: ${m.body}`).join("\n"));
    await a.from("conversation_messages").insert({ dealership_id: d, conversation_id: conv.id, kind: "note", body: (english
      ? `AI-TRANSLATED to English from ${langOf(st.language).english} — may be imperfect. The original messages above are the record; confirm prices, trade details, contact info and any legal/credit terms with the customer.\n\n${english}`
      : `Customer language: ${langOf(st.language).english}. Automatic English translation was unavailable — use the original messages above and confirm details with the customer.`).slice(0, 3900) });
  }
  await a.from("conversations").update({ handoff_status: "requested", handoff_reason: f.humanRequested ? "Customer asked for a person" : f.testDrive?.wanted ? "Test drive request" : "Dave completed intake" }).eq("id", conv.id);
  // Manager-configured follow-up: enroll only with consent and an active cadence.
  let enrolled = false;
  if (f.contactConsent) {
    const [{ data: cad }, { data: dl }, { data: s }] = await Promise.all([
      a.from("followup_cadences").select("id, steps, active").eq("dealership_id", d).eq("trigger_kind", "new_qr_lead").maybeSingle(),
      a.from("dealerships").select("timezone").eq("id", d).single(),
      a.from("followup_settings").select("*").eq("dealership_id", d).maybeSingle(),
    ]);
    if (cad?.active) {
      const { data: enr } = await a.from("followup_enrollments").insert({ dealership_id: d, customer_id: cust.id, cadence_id: cad.id, created_by: c.userId }).select("id, started_at").single();
      if (enr) {
        const plan = planSchedule(new Date(enr.started_at), cad.steps as Step[], dl.timezone, { businessStart: s?.business_start ?? "09:00", businessEnd: s?.business_end ?? "19:00", quietStart: s?.quiet_start ?? "20:00", quietEnd: s?.quiet_end ?? "09:00" });
        await a.from("followup_touches").insert(plan.map((p) => ({ dealership_id: d, enrollment_id: enr.id, customer_id: cust.id, step_index: p.stepIndex, channel: p.channel, template_id: p.templateId, scheduled_for: p.scheduledFor.toISOString(), idempotency_key: `${enr.id}:${p.stepIndex}` })));
        enrolled = true;
      }
    }
  }
  await audit(c, d, "dave.handoff", "customer", cust.id, { session: sess.id, conversation: conv.id, enrolled });
  return { customerId: cust.id, conversationId: conv.id, enrolled };
}
