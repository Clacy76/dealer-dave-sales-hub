import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { sanitizeProposals, type Proposal } from "./catalog";
import { canUseAgent } from "./access";
import { DEFAULT_ASSISTANT_NAME } from "./identity";
import { resolveExecutiveTool } from "./executive";
import { academyLaunch } from "@/lib/academy/launch";

const Focus = z.object({ type: z.enum(["general", "lead", "conversation", "vehicle", "appointment", "deal"]), id: z.string().uuid().optional() });

export const assistantChat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    dealershipId: z.string().uuid(), agent: z.enum(["sales", "bdc", "desk"]), threadId: z.string().uuid().optional(),
    focus: Focus, message: z.string().trim().min(1).max(2000), timezone: z.string().max(60), now: z.string().max(80),
  }).parse(d))
  .handler(async ({ data, context }) => {
    const sb = context.supabase; const uid = context.userId;
    if (!await canUseAgent(sb, uid, data.dealershipId, data.agent)) return { error: "Not allowed. Desk Manager requires owner or store admin access." };
    if (data.focus.type === "deal" && !await canUseAgent(sb, uid, data.dealershipId, "desk")) return { error: "Deal worksheets are available to verified dealership management only." };
    if (resolveExecutiveTool(data.message) === "academy") return { academy: academyLaunch() };
    // Thread: reuse (continuity) or create. RLS limits to the caller's own threads.
    let threadId = data.threadId;
    if (threadId) {
      const { data: t } = await sb.from("assistant_threads").select("id, dealership_id, agent").eq("id", threadId).maybeSingle();
      if (!t || t.dealership_id !== data.dealershipId || t.agent !== data.agent) return { error: "Chat not found." };
    } else {
      const { data: t, error } = await sb.from("assistant_threads").insert({ dealership_id: data.dealershipId, user_id: uid, agent: data.agent, context_type: data.focus.type, context_id: data.focus.id ?? null, title: data.message.slice(0, 60) }).select("id").single();
      if (error || !t) return { error: "Could not start chat." };
      threadId = t.id;
    }

    // Authorized context: every read runs as the user under RLS, so consultants only see their own customers.
    const ctx: Record<string, unknown> = {}; let customerId: string | null = null; let conversationId: string | null = null; let vehicleId: string | null = null;
    const { readGamePlanContext } = await import('@/lib/game-plan/context.server');
    ctx['daily_game_plan'] = await readGamePlanContext(sb, data.dealershipId);
    const f = data.focus;
    if (f.id) {
      if (f.type === "conversation") { const { data: c } = await sb.from("conversations").select("id, customer_id, channel, status, handoff_status, handoff_reason, dealership_id").eq("id", f.id).maybeSingle(); if (c?.dealership_id === data.dealershipId) { conversationId = c.id; customerId = c.customer_id; ctx["conversation"] = { channel: c.channel, status: c.status, handoff: c.handoff_status, reason: c.handoff_reason }; } }
      if (f.type === "lead") customerId = f.id;
      if (f.type === "appointment") { const { data: a } = await sb.from("appointments").select("customer_id, kind, starts_at, status, notes, dealership_id").eq("id", f.id).maybeSingle(); if (a?.dealership_id === data.dealershipId) { customerId = a.customer_id; ctx["appointment"] = { kind: a.kind, starts_at: a.starts_at, status: a.status, notes: a.notes }; } }
      if (f.type === "deal") { const { data: d } = await sb.from("deals").select("id, customer_id, vehicle_id, status, dealership_id, approved_pencil_id").eq("id", f.id).maybeSingle(); if (d?.dealership_id === data.dealershipId) { customerId = d.customer_id; vehicleId = d.vehicle_id; const { data: p } = await sb.from("deal_pencils").select("label, inputs, results, created_at, id").eq("deal_id", d.id).order("created_at", { ascending: false }).limit(3); ctx["deal"] = { status: d.status, approved: !!d.approved_pencil_id, recent_pencils: p?.map((x) => ({ label: x.label, inputs: x.inputs, results: x.results, approved: x.id === d.approved_pencil_id })) }; } }
      if (f.type === "vehicle") vehicleId = f.id;
    }
    if (customerId) {
      const { data: c } = await sb.from("customers").select("first_name, last_name, status, source, contact_consent_at, created_at, dealership_id").eq("id", customerId).eq("dealership_id", data.dealershipId).maybeSingle();
      if (c?.dealership_id === data.dealershipId) {
        ctx["customer"] = { first_name: c.first_name, last_name: c.last_name, status: c.status, source: c.source, contact_consent_at: c.contact_consent_at, since: c.created_at };
        const { data: convs } = await sb.from("conversations").select("id, handler, status, handoff_status, handoff_reason").eq("customer_id", customerId).eq("dealership_id", data.dealershipId);
        ctx["conversations"] = convs ?? [];
        const ids = (convs ?? []).map((v) => v.id);
        if (!conversationId && ids.length === 1) conversationId = ids[0] ?? null;
        const { data: msgs } = ids.length ? await sb.from("conversation_messages").select("kind, body, created_at").in("conversation_id", ids).order("created_at", { ascending: false }).limit(25) : { data: [] };
        ctx["recent_messages"] = (msgs ?? []).reverse();
        const { data: tasks } = await sb.from("sales_tasks").select("title, due_at").eq("customer_id", customerId).eq("status", "open");
        ctx["open_tasks"] = tasks;
      } else customerId = null;
    }
    if (vehicleId) { const { data: v } = await sb.from("vehicles").select("year, make, model, trim_level, price, mileage, status, stock_number, dealership_id").eq("id", vehicleId).maybeSingle(); if (v?.dealership_id === data.dealershipId) { const { dealership_id: _d, ...rest } = v; ctx["vehicle"] = rest; } }

    const { data: history } = await sb.from("assistant_messages").select("role, body").eq("thread_id", threadId).order("created_at", { ascending: false }).limit(16);
    await sb.from("assistant_messages").insert({ thread_id: threadId, role: "user", body: data.message });

    const { getAgentProvider } = await import("./workforce.server");
    const { buildInstructions, PERSONAS, friendlyAiError } = await import("./personas.server");
    const provider = getAgentProvider();
    const { data: dealer } = await sb.from("dealerships").select("name, dealer_type, website, default_language, timezone").eq("id", data.dealershipId).maybeSingle();
    const role = data.agent === "sales" ? `You are "${DEFAULT_ASSISTANT_NAME}", the internal DealerIQ Executive Assistant for employees. Dave is the separate customer-facing vehicle sales agent, never your identity. Help summarize authorized leads, draft scripts and suggest next actions for human review. Never claim an unavailable action or publishing happened.` : PERSONAS[data.agent];
    const system = `${buildInstructions(role, dealer ?? null)}
You may PROPOSE up to 3 actions for the user to confirm (never claim they are done): {"type":"task","title","due_at" ISO}${customerId ? ', {"type":"appointment","starts_at" ISO,"minutes","kind":"test_drive|visit|delivery|phone","notes"}' : ""}${conversationId ? ', {"type":"note","body"} (internal note, never sent to customer)' : ""}.
User timezone ${data.timezone}, now ${data.now}. Reply ONLY with JSON {"reply": markdown string, "proposals": [...]}.`;
    const input = `Context (authorized): ${JSON.stringify(ctx)}\n\nEarlier chat:\n${(history ?? []).reverse().map((m) => `${m.role}: ${m.body}`).join("\n").slice(-6000)}\n\nuser: ${data.message}`;
    let reply = ""; let proposals: Proposal[] = [];
    try {
      const raw = JSON.parse(await provider.complete({ task: "assistant", system, input }));
      reply = String(raw.reply ?? "").slice(0, 5000) || "I don't have an answer for that.";
      proposals = sanitizeProposals(raw.proposals, { hasCustomer: !!customerId, hasConversation: !!conversationId });
    } catch (e) {
      console.error("assistant", e);
      reply = friendlyAiError(e instanceof Error ? e.message : String(e));
    }
    await sb.from("assistant_messages").insert({ thread_id: threadId, role: "assistant", body: reply, proposals: proposals.map((p) => ({ ...p, customer_id: customerId, conversation_id: conversationId, vehicle_id: vehicleId })) as never });
    await sb.from("assistant_threads").update({ updated_at: new Date().toISOString() }).eq("id", threadId);
    await sb.from("audit_events").insert({ dealership_id: data.dealershipId, actor_id: uid, action: "assistant.chat", entity: "assistant_thread", entity_id: threadId, details: { agent: data.agent, focus: f.type, provider: provider.id, proposals: proposals.length } as never });
    return { threadId };
  });

export const assistantAct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ messageId: z.string().uuid(), index: z.number().int().min(0).max(2), decision: z.enum(["confirm", "dismiss"]) }).parse(d))
  .handler(async ({ data, context }) => {
    const sb = context.supabase; const uid = context.userId;
    const { data: m } = await sb.from("assistant_messages").select("id, proposals, thread_id, assistant_threads(dealership_id, agent)").eq("id", data.messageId).maybeSingle();
    if (!m) return { error: "Not found." };
    const list = (m.proposals as unknown as (Proposal & { customer_id: string | null; conversation_id: string | null; vehicle_id: string | null })[]) ?? [];
    const p = list[data.index]; const t = m.assistant_threads as unknown as { dealership_id: string; agent: string };
    if (!t) return { error: "Not found." };
    if (!["sales", "bdc", "desk"].includes(t.agent)) return { error: "Not allowed." };
    if (!await canUseAgent(sb, uid, t.dealership_id, t.agent as "sales" | "bdc" | "desk")) return { error: "Not allowed." };
    if (!p || p.status !== "pending") return { error: "This action was already handled." };
    let result = "Dismissed"; let ok = true;
    if (data.decision === "confirm") {
      // Writes run as the user; RLS decides whether they may act on this customer/conversation.
      let err: { message: string } | null = null;
      if (p.type === "task") ({ error: err } = await sb.from("sales_tasks").insert({ dealership_id: t.dealership_id, assigned_to: uid, customer_id: p.customer_id, title: p.title, due_at: p.due_at, kind: "follow_up", source: "copilot" }));
      if (p.type === "appointment") {
        if (!p.customer_id) return { error: "Customer context required." };
        const s = new Date(p.starts_at); ({ error: err } = await sb.from("appointments").insert({ dealership_id: t.dealership_id, assigned_to: uid, customer_id: p.customer_id, vehicle_id: p.vehicle_id, kind: p.kind, starts_at: s.toISOString(), ends_at: new Date(s.getTime() + p.minutes * 60000).toISOString(), notes: p.notes || null, source: "copilot" }));
      }
      if (p.type === "note") {
        if (!p.conversation_id) return { error: "Conversation context required." };
        ({ error: err } = await sb.from("conversation_messages").insert({ dealership_id: t.dealership_id, conversation_id: p.conversation_id, kind: "note", body: `[AI assistant, confirmed] ${p.body}`, author_id: uid }));
      }
      ok = !err; result = err ? "Not allowed or failed" : "Done";
      if (err) console.error("assistantAct", err.message);
    }
    list[data.index] = { ...p, status: data.decision === "dismiss" ? "dismissed" : ok ? "done" : "failed", result };
    await sb.from("assistant_messages").update({ proposals: list as never }).eq("id", m.id);
    await sb.from("audit_events").insert({ dealership_id: t.dealership_id, actor_id: uid, action: `assistant.${data.decision}`, entity: "assistant_message", entity_id: m.id, details: { agent: t.agent, type: p.type, ok } as never });
    return { ok, result };
  });
