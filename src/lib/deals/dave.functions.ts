import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { applyScenario, calculatePencil, validatePencil, type PencilInputs, type ScenarioRequest } from "./math";
import { describeProduct, describeProgram, isProgramLive, rateProgramFor, type Program, type ProtectionProduct } from "./programs";

const SYSTEM = `You are Dave, the DealerIQ deal desk assistant for dealership staff.
You can do exactly one action: propose alternative pencil scenarios that change ONLY term (months), cash down ($) and APR (%).
Rules:
- Never change selling price, fees, taxes, trades, products or rebates.
- Only set aprPct if the user states an APR; otherwise omit it (the current APR is kept). Never invent lender rates.
- To use a dealer special rate from DEALER PROGRAMS, set rateProgramId to its id instead of aprPct; the system applies its APR only when the term qualifies.
- You may mention dealer rebates, incentives, giveaways, guarantees and protection products ONLY from the lists provided, with their fine print; never invent one.
- Never say a lender approved anything, and never promise a rate or payment to a customer. Payments are estimates computed by the system, not by you.
- At most 6 scenarios. Terms 12-96 months. Down 0-200000.
Reply ONLY with JSON: {"reply": string (one or two short sentences), "scenarios": [{"label": string (<=40 chars), "termMonths"?: number, "cashDown"?: number, "aprPct"?: number, "rateProgramId"?: string}]}.
If the request is not about creating scenarios, return an empty scenarios array and explain briefly what you can do.`;

const Scenario = z.object({
  label: z.string().min(1).max(40),
  termMonths: z.number().int().min(12).max(96).optional(),
  cashDown: z.number().min(0).max(200000).optional(),
  aprPct: z.number().min(0).max(36).optional(),
  rateProgramId: z.string().uuid().optional(),
});

export const daveCreateScenarios = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ dealId: z.string().uuid(), request: z.string().min(1).max(500) }).parse(d))
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    // RLS: the caller must be able to see this deal.
    const { data: deal } = await sb.from("deals").select("id, dealership_id, status").eq("id", data.dealId).maybeSingle();
    if (!deal) return { reply: "I can't find that deal for your account.", created: [] as { label: string; monthlyPayment: number }[] };
    const management = await sb.rpc("is_dealer_manager", { _u: context.userId, _d: deal.dealership_id });
    if (management.error || management.data !== true) return { reply: "Deal desking is available to verified dealership management only.", created: [] as { label: string; monthlyPayment: number }[] };
    if (deal.status !== "working" && deal.status !== "declined")
      return { reply: "This deal is waiting for approval or already decided, so I won't add or change pencils. Approved terms stay exactly as the manager approved them.", created: [] };
    const { data: last } = await sb.from("deal_pencils").select("inputs").eq("deal_id", deal.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!last) return { reply: "Save one pencil first so I have the price, fees and trade to work from.", created: [] };
    const base = last.inputs as unknown as PencilInputs;

    const [pr, pp] = await Promise.all([
      sb.from("dealer_programs").select("*").eq("dealership_id", deal.dealership_id).eq("active", true),
      sb.from("dealer_protection_products").select("*").eq("dealership_id", deal.dealership_id).eq("active", true),
    ]);
    const today = new Date();
    const programs = ((pr.data ?? []) as unknown as Program[]).filter((p) => isProgramLive(p, today));
    const products = (pp.data ?? []) as unknown as ProtectionProduct[];
    const knowledge = `DEALER PROGRAMS (current):\n${programs.map((p) => `- id ${p.id} [${p.kind}] ${describeProgram(p)}${p.fine_print ? ` (fine print: ${p.fine_print})` : ""}`).join("\n") || "- none entered"}\nPROTECTION PRODUCTS:\n${products.map((p) => `- ${describeProduct(p)}`).join("\n") || "- none entered"}`;
    const { generateChatCompletion, GatewayError } = await import("@lovable.dev/ai-gateway");
    let parsed: { reply: string; scenarios: z.infer<typeof Scenario>[] };
    try {
      const res = await generateChatCompletion({
        model: "openai/gpt-6.1-terra",
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM },
          { role: "system", content: knowledge },
          { role: "user", content: `Current pencil: term ${base.termMonths} months, cash down $${base.cashDown}, APR ${base.aprPct}%, deal type ${base.dealType ?? "finance"}.\nRequest: ${data.request}` },
        ],
      });
      const text = res.choices?.[0]?.message?.content;
      const raw = JSON.parse(typeof text === "string" ? text : "{}") as { reply?: unknown; scenarios?: unknown[] };
      parsed = {
        reply: typeof raw.reply === "string" ? raw.reply.slice(0, 400) : "",
        scenarios: (Array.isArray(raw.scenarios) ? raw.scenarios : []).slice(0, 6).flatMap((s) => { const r = Scenario.safeParse(s); return r.success ? [r.data] : []; }),
      };
    } catch (e) {
      if (e instanceof GatewayError) return { reply: e.code === "payment_required" ? "AI credits are used up for this workspace. You can still build pencils by hand." : "I'm unavailable right now. Please try again shortly.", created: [] };
      return { reply: "I couldn't understand that. Try: \"60, 72 and 84 months with $3,000 down\".", created: [] };
    }

    const created: { label: string; monthlyPayment: number }[] = [];
    for (const s of parsed.scenarios) {
      let req: ScenarioRequest = { label: s.label, termMonths: s.termMonths, cashDown: s.cashDown, aprPct: s.aprPct };
      if (s.rateProgramId) {
        const rp = rateProgramFor(programs, s.rateProgramId, s.termMonths ?? base.termMonths, today);
        if (!rp) continue; // never guess: skip scenarios whose rate program doesn't qualify
        req = { ...req, aprPct: Number(rp.apr_pct) };
      }
      const inputs = applyScenario(base, req);
      if (validatePencil(inputs).length) continue;
      const results = calculatePencil(inputs);
      const label = `Dave: ${s.label}`.slice(0, 60);
      const { error } = await sb.from("deal_pencils").insert({ dealership_id: deal.dealership_id, deal_id: deal.id, label, inputs: inputs as never, results: results as never, created_by: context.userId });
      if (!error) created.push({ label, monthlyPayment: results.monthlyPayment });
    }
    await sb.from("audit_events").insert({ dealership_id: deal.dealership_id, actor_id: context.userId, action: "dave.scenarios_created", entity: "deal", entity_id: deal.id, details: { request: data.request, created: created.map((c) => c.label) } });
    return { reply: parsed.reply || (created.length ? "Here are the scenarios." : "No scenarios created."), created };
  });
