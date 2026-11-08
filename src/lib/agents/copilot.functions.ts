import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const JSON_ONLY = "Texts under 300 characters. Reply ONLY with JSON as instructed.";

const Input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("summarize"), dealershipId: z.string().uuid(), customerId: z.string().uuid() }),
  z.object({ action: z.literal("draft"), dealershipId: z.string().uuid(), customerId: z.string().uuid(), intent: z.string().min(1).max(300), channel: z.enum(["text", "email"]) }),
  z.object({ action: z.literal("prioritize"), dealershipId: z.string().uuid() }),
  z.object({ action: z.literal("suggest_training"), dealershipId: z.string().uuid(), customerId: z.string().uuid().optional(), need: z.string().min(1).max(300) }),
  z.object({ action: z.literal("coach"), dealershipId: z.string().uuid(), customerId: z.string().uuid().optional(), question: z.string().min(1).max(600) }),
  z.object({ action: z.literal("suggest_vehicles"), dealershipId: z.string().uuid(), customerId: z.string().uuid().optional(), wants: z.string().min(1).max(300) }),
  z.object({ action: z.literal("schedule"), dealershipId: z.string().uuid(), customerId: z.string().uuid(), request: z.string().min(1).max(300), timezone: z.string().max(60), now: z.string().max(80) }),
]);

type Out =
  | { kind: "text"; text: string }
  | { kind: "draft"; text: string; warnings: string[] }
  | { kind: "priorities"; items: { ref: string; reason: string }[]; text: string }
  | { kind: "vehicles"; items: { id: string; reason: string }[]; text: string }
  | { kind: "appointment"; proposal: { starts_at: string; minutes: number; kind: "test_drive" | "visit" | "delivery" | "phone"; notes: string } | null; text: string }
  | { kind: "training"; items: { id: string; title: string; url: string; reason: string }[]; text: string }
  | { kind: "error"; text: string };

const BANNED = [/\bapproved\b/i, /guarantee/i, /\bssn\b|social security/i, /no credit check/i, /\b\d{1,2}(\.\d+)?\s?% apr\b/i];

export const copilot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => Input.parse(d))
  .handler(async ({ data, context }): Promise<Out> => {
    const sb = context.supabase;
    const { data: member } = await sb.rpc("is_member", { _user_id: context.userId, _dealership_id: data.dealershipId });
    if (!member) return { kind: "error", text: "Not allowed." };
    const { getAgentProvider } = await import("./workforce.server");
    const { buildInstructions, CLOSER, friendlyAiError } = await import("./personas.server");
    const provider = getAgentProvider();
    const { data: dealer } = await sb.from("dealerships").select("name, dealer_type, website, default_language, timezone").eq("id", data.dealershipId).maybeSingle();
    const RULES = `${buildInstructions(CLOSER, dealer ?? null)}\n\n${JSON_ONLY}`;
    const audit = (details: Record<string, unknown>) =>
      sb.from("audit_events").insert({ dealership_id: data.dealershipId, actor_id: context.userId, action: `copilot.${data.action}`, entity: "copilot", details: { provider: provider.id, ...details } as never });

    // Customer context, loaded as the user (RLS: consultants only get their own customers).
    async function customerContext(id: string) {
      const { data: c } = await sb.from("customers").select("id, first_name, last_name, status, source, created_at, vehicle_id").eq("id", id).maybeSingle();
      if (!c) return null;
      const { data: convs } = await sb.from("conversations").select("id, channel, status, handoff_reason").eq("customer_id", id);
      const ids = (convs ?? []).map((v) => v.id);
      const { data: msgs } = ids.length ? await sb.from("conversation_messages").select("kind, body, created_at").in("conversation_id", ids).order("created_at", { ascending: false }).limit(40) : { data: [] };
      const { data: deals } = await sb.from("deals").select("status, updated_at").eq("customer_id", id);
      const { data: tasks } = await sb.from("sales_tasks").select("title, due_at, status").eq("customer_id", id).eq("status", "open");
      return { customer: { first_name: c.first_name, status: c.status, source: c.source, since: c.created_at }, conversations: convs, recent_messages: (msgs ?? []).reverse(), deals, open_tasks: tasks };
    }

    try {
      const { GatewayError } = await import("@lovable.dev/ai-gateway");
      try {
        if (data.action === "summarize") {
          const ctx = await customerContext(data.customerId);
          if (!ctx) return { kind: "error", text: "Customer not found for your account." };
          const raw = JSON.parse(await provider.complete({ task: "summarize", system: RULES, input: `Summarize this lead for the salesperson in 3-5 bullet lines: who, what they want, where things stand, next best step. JSON {"summary": string}.\n${JSON.stringify(ctx)}` }));
          await audit({ customer_id: data.customerId });
          return { kind: "text", text: String(raw.summary ?? "").slice(0, 1500) || "Nothing to summarize yet." };
        }
        if (data.action === "draft") {
          const ctx = await customerContext(data.customerId);
          if (!ctx) return { kind: "error", text: "Customer not found for your account." };
          const raw = JSON.parse(await provider.complete({ task: "draft", system: RULES, input: `Draft a ${data.channel} from the salesperson. Goal: ${data.intent}. JSON {"draft": string}.\n${JSON.stringify(ctx)}` }));
          const text = String(raw.draft ?? "").slice(0, 2000);
          const warnings = BANNED.filter((r) => r.test(text)).map((r) => `Review wording: matches "${r.source}". Avoid financing promises or sensitive data.`);
          await audit({ customer_id: data.customerId, warnings: warnings.length });
          return { kind: "draft", text, warnings };
        }
        if (data.action === "suggest_training") {
          const { academyModules, keepRealLessons, academyUrl } = await import("@/lib/academy/catalog");
          const ctx = data.customerId ? await customerContext(data.customerId) : null;
          if (data.customerId && !ctx) return { kind: "error", text: "Customer not found for your account." };
          const catalog = academyModules.map((m) => ({ id: m.id, title: m.title, lessons: m.lessons }));
          const raw = JSON.parse(await provider.complete({ task: "summarize", system: RULES, input: `Recommend up to 3 DealerIQ Academy courses for this salesperson need. Use ONLY ids from the catalog; if nothing fits return an empty list. Name the specific lesson title from the catalog in the reason. JSON {"items":[{"id":string,"reason":string}],"note":string}.\nNeed: ${data.need}${ctx ? `\nCustomer context: ${JSON.stringify(ctx)}` : ""}\nCatalog: ${JSON.stringify(catalog)}` }));
          const items = keepRealLessons<{ id: string; reason: string }>(Array.isArray(raw.items) ? raw.items.map((i: { id?: unknown; reason?: unknown }) => ({ id: String(i.id ?? ""), reason: String(i.reason ?? "").slice(0, 300) })) : []).slice(0, 3)
            .map((i) => ({ ...i, title: academyModules.find((m) => m.id === i.id)!.title, url: academyUrl(i.id) }));
          await audit({ customer_id: data.customerId ?? null, suggested: items.map((i) => i.id) });
          return { kind: "training", items, text: String(raw.note ?? "").slice(0, 400) };
        }
        if (data.action === "coach") {
          const ctx = data.customerId ? await customerContext(data.customerId) : null;
          if (data.customerId && !ctx) return { kind: "error", text: "Customer not found for your account." };
          const raw = JSON.parse(await provider.complete({ task: "summarize", system: RULES, input: `Salesperson asks: ${data.question}\nAnswer as Closer with practical, word-for-word help. JSON {"answer": string}.${ctx ? `\nCustomer context: ${JSON.stringify(ctx)}` : ""}` }));
          await audit({ customer_id: data.customerId ?? null });
          return { kind: "text", text: String(raw.answer ?? "").slice(0, 3000) || "No answer." };
        }
        if (data.action === "prioritize") {
          const now = new Date().toISOString();
          const [{ data: tasks }, { data: q }, { data: appts }, { data: leads }] = await Promise.all([
            sb.from("sales_tasks").select("id, title, due_at, kind").eq("assigned_to", context.userId).eq("status", "open").order("due_at").limit(30),
            sb.rpc("handoff_queue", { _dealership_id: data.dealershipId }),
            sb.from("appointments").select("id, kind, starts_at").eq("assigned_to", context.userId).eq("status", "scheduled").gte("starts_at", now).order("starts_at").limit(10),
            sb.from("customers").select("id, first_name, status, created_at").eq("assigned_to", context.userId).in("status", ["new", "contacted", "qualified", "negotiating"]).limit(30),
          ]);
          const items = [
            ...(q ?? []).map((h) => ({ ref: `handoff:${h.conversation_id}`, what: `Handoff (${h.status}) ${h.customer_first_name}, due ${h.sla_due_at}` })),
            ...(tasks ?? []).map((t) => ({ ref: `task:${t.id}`, what: `${t.kind}: ${t.title}, due ${t.due_at}` })),
            ...(appts ?? []).map((a) => ({ ref: `appt:${a.id}`, what: `${a.kind} at ${a.starts_at}` })),
            ...(leads ?? []).map((l) => ({ ref: `lead:${l.id}`, what: `Lead ${l.first_name} (${l.status}) since ${l.created_at}` })),
          ];
          if (!items.length) return { kind: "priorities", items: [], text: "Nothing open. Nice work." };
          const raw = JSON.parse(await provider.complete({ task: "prioritize", system: RULES, input: `Now: ${now}. Rank the top 7 items to do next (overdue handoffs first). JSON {"items":[{"ref": string, "reason": string}], "note": string}.\n${JSON.stringify(items)}` }));
          const valid = new Set(items.map((i) => i.ref));
          const ranked = (Array.isArray(raw.items) ? raw.items : []).filter((i: { ref?: unknown }) => typeof i.ref === "string" && valid.has(i.ref)).slice(0, 7)
            .map((i: { ref: string; reason?: unknown }) => ({ ref: i.ref, reason: String(i.reason ?? "").slice(0, 200) }));
          await audit({ count: ranked.length });
          return { kind: "priorities", items: ranked, text: String(raw.note ?? "").slice(0, 300) };
        }
        if (data.action === "suggest_vehicles") {
          const { data: cars } = await sb.from("vehicles").select("id, year, make, model, trim_level, price, mileage, body_style, exterior_color, condition, stock_number")
            .eq("dealership_id", data.dealershipId).eq("status", "available").limit(150);
          if (!cars?.length) return { kind: "vehicles", items: [], text: "No available vehicles in inventory." };
          const raw = JSON.parse(await provider.complete({ task: "suggest_vehicles", system: RULES, input: `Customer wants: ${data.wants}. Pick up to 4 best matches ONLY from this in-stock list by id. JSON {"items":[{"id": string, "reason": string}], "note": string}.\n${JSON.stringify(cars)}` }));
          const ids = new Set(cars.map((c) => c.id));
          const picks = (Array.isArray(raw.items) ? raw.items : []).filter((i: { id?: unknown }) => typeof i.id === "string" && ids.has(i.id)).slice(0, 4)
            .map((i: { id: string; reason?: unknown }) => ({ id: i.id, reason: String(i.reason ?? "").slice(0, 200) }));
          await audit({ customer_id: data.customerId ?? null, picks: picks.map((p: { id: string }) => p.id) });
          return { kind: "vehicles", items: picks, text: String(raw.note ?? "").slice(0, 300) };
        }
        // schedule: propose only; the salesperson confirms in the UI, which then saves it.
        const raw = JSON.parse(await provider.complete({ task: "schedule", system: RULES, input: `Current time ${data.now} in ${data.timezone}. Turn this request into ONE appointment proposal. JSON {"starts_at": ISO-8601 with offset, "minutes": number, "kind": "test_drive"|"visit"|"delivery"|"phone", "notes": string, "note": string}. If no clear date/time, set starts_at to "".\nRequest: ${data.request}` }));
        const start = new Date(String(raw.starts_at ?? ""));
        const kinds = ["test_drive", "visit", "delivery", "phone"] as const;
        const kind = kinds.includes(raw.kind) ? raw.kind as (typeof kinds)[number] : "visit";
        const minutes = Math.min(240, Math.max(15, Number(raw.minutes) || 60));
        await audit({ customer_id: data.customerId, proposed: Number.isFinite(start.getTime()) });
        if (!Number.isFinite(start.getTime()) || start.getTime() < Date.now()) return { kind: "appointment", proposal: null, text: "I couldn't find a clear future date and time. Try: \"test drive Saturday 10am\"." };
        return { kind: "appointment", proposal: { starts_at: start.toISOString(), minutes, kind, notes: String(raw.notes ?? "").slice(0, 300) }, text: String(raw.note ?? "Please confirm this appointment.").slice(0, 300) };
      } catch (e) {
        if (e instanceof GatewayError) return { kind: "error", text: friendlyAiError(`${e.code} ${e.httpStatus ?? ""}`) };
        throw e;
      }
    } catch {
      return { kind: "error", text: "The copilot couldn't complete that. Please try again." };
    }
  });
