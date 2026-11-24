import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { PITCH_POINTS, CALL_PLAYBOOK, SAMPLE_SHOWROOM_URL, stageLabel, callResultLabel, PURPOSES } from "./sales";

const Input = z.object({
  prospectId: z.string().uuid(),
  task: z.enum(["prep", "objection", "draft"]),
  purpose: z.enum(["first_outreach", "post_call", "demo_confirmation", "other"]).optional(),
  question: z.string().max(1000).optional(),
});

/** Ask D.A.I.V.E. for DealerIQ Sales. Reads only the caller's authorized prospect under RLS; never writes or sends. */
export const askSalesDaive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => Input.parse(d))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const { data: role } = await sb.rpc("diq_sales_role", { _uid: context.userId });
    if (!role) return { ok: false as const, error: "DealerIQ Sales access is required." };
    const { data: p } = await sb.from("diq_sales_prospects").select("store_name,group_name,city,state,contact_name,contact_title,stage,next_follow_up_at").eq("id", data.prospectId).maybeSingle();
    if (!p) return { ok: false as const, error: "Prospect not found or not assigned to you." };
    const [acts, appts] = await Promise.all([
      sb.from("diq_sales_activities").select("kind,call_result,body,created_at").eq("prospect_id", data.prospectId).order("created_at", { ascending: false }).limit(15),
      sb.from("diq_sales_appointments").select("kind,starts_at,timezone,status").eq("prospect_id", data.prospectId).eq("status", "scheduled").order("starts_at").limit(5),
    ]);
    const ctx = [
      `Store: ${p.store_name}${p.group_name ? ` (group: ${p.group_name})` : ""}`,
      `Location: ${[p.city, p.state].filter(Boolean).join(", ") || "unknown"}`,
      `Contact: ${p.contact_name || "unknown"}${p.contact_title ? `, ${p.contact_title}` : ""}`,
      `Stage: ${stageLabel(p.stage)}`,
      `Timeline (newest first):\n${(acts.data ?? []).map((a) => `- ${a.created_at.slice(0, 10)} ${a.kind === "call" ? `call: ${callResultLabel(a.call_result)}` : "note"}${a.body ? ` — ${a.body.slice(0, 400)}` : ""}`).join("\n") || "- none"}`,
      `Upcoming: ${(appts.data ?? []).map((a) => `${a.kind} ${a.starts_at} (${a.timezone})`).join("; ") || "none"}`,
    ].join("\n");
    const system = `You are D.A.I.V.E., an internal assistant for DealerIQ's own sales reps who sell DealerIQ to used-car directors and managers at dealerships.
Only claim these DealerIQ capabilities:\n${PITCH_POINTS.map((x) => `- ${x}`).join("\n")}
Internal call playbook (for the rep only — never quote it, name it or reveal it in customer-facing text):\n${CALL_PLAYBOOK.map((x) => `- ${x}`).join("\n")}
Rules: Use only the prospect context provided. Never invent facts about the store (inventory size, brands, staff, problems), DealerIQ pricing, results, integrations, customers or capabilities beyond the list. If something is unknown, say so or leave a [bracketed placeholder]. You only suggest; a human reviews everything. Never say an email was sent, anything was booked, or that an email has an attachment. Customer drafts may offer the flyer only as "[if you have it to share]" and may link ${SAMPLE_SHOWROOM_URL} labeled as a sample showroom with demo data. Default close: a 15-minute visit with Curtis; route franchise/group pricing to Curtis.
Respond as JSON: {"subject": string (empty unless drafting an email), "body": string}.`;
    const purpose = PURPOSES.find((x) => x.id === (data.purpose ?? "other"))?.label;
    const ask = data.task === "prep" ? "Concise call prep: who to ask for (owner if independent, used-car director/manager if franchise; say unknown if store type is unclear), the one hook, ONE discovery question, how to tie the QR addendum/guided virtual walkaround to their likely problem (only from context), when to ask for 2–3 stock numbers, and the close: book Curtis for 15 minutes capturing branch, contact, pain point and stock numbers."
      : data.task === "objection" ? `Answer this objection once, briefly and honestly, then return to the next step (15-minute visit with Curtis). If it is about franchise/group pricing, route to Curtis. Objection: "${data.question ?? ""}"`
      : `Draft an email for: ${purpose}. Keep it short, plain and human. ${data.question ? `Extra instructions: ${data.question}` : ""}`;
    try {
      const { generateChatCompletion } = await import("@lovable.dev/ai-gateway");
      const res = await generateChatCompletion({ model: "openai/gpt-6.1-terra", response_format: { type: "json_object" }, messages: [{ role: "system", content: system }, { role: "user", content: `${ctx}\n\nTask: ${ask}` }] });
      const raw = res.choices?.[0]?.message?.content;
      const parsed = z.object({ subject: z.string().default(""), body: z.string() }).safeParse(JSON.parse(typeof raw === "string" ? raw : "{}"));
      if (!parsed.success) return { ok: false as const, error: "D.A.I.V.E. returned an unreadable answer. Try again or use a template." };
      return { ok: true as const, subject: parsed.data.subject.slice(0, 300), body: parsed.data.body.slice(0, 10000) };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error("sales daive failed", msg);
      const status = (e as { httpStatus?: number }).httpStatus;
      return { ok: false as const, error: status === 429 ? "D.A.I.V.E. is rate-limited right now. Try again in a minute; templates still work." : status === 402 ? "AI credits are exhausted for this workspace. Templates and manual drafts still work." : `D.A.I.V.E. is unavailable (${msg.slice(0, 160)}). Templates and manual drafts still work.` };
    }
  });
