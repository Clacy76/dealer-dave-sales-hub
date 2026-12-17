import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { MyPlanCoach } from "./my-plan";

const Input = z.object({
  dealershipId: z.string().uuid(),
  weekday: z.string().min(1).max(12),
  items: z.array(z.object({ id: z.string().min(1).max(80), text: z.string().min(1).max(300) })).min(1).max(60),
});

const RULES = `You are an experienced car-dealership sales manager helping one salesperson plan today.
You get today's list: appointments, follow-ups, new leads, the manager's targets and everyday standards such as phone calls and social posts.
Return:
- order: every item id, in the order to work them today. Timed appointments stay in time order; overdue follow-ups and new leads come early; fit calls and posts around them.
- notes: a short practical tip (under 140 characters) only for items where it helps. For the phone-call item, suggest how to split the calls using only the follow-ups and new leads in the list. For each posting item, give one specific post idea the salesperson can make themselves today.
- extras: up to 3 more to-dos a car salesperson should do today that are not already on the list. Use none if the list is already full.
Rules: never invent customers, vehicles, prices, payments, rates, appointments or results. Use only names that appear in the list. Never promise financing or approval. The salesperson makes and publishes their own posts; do not say a post was scheduled or sent. Plain, encouraging language.`;

export type CoachResult = { ok: true; coach: MyPlanCoach } | { ok: false };

/** AI help for the signed-in person's own daily list. It only orders, tips and suggests; the list itself is built and saved by the person's own session. */
export const coachMyPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => Input.parse(d))
  .handler(async ({ data, context }): Promise<CoachResult> => {
    const { data: member } = await context.supabase.rpc("is_member", { _user_id: context.userId, _dealership_id: data.dealershipId });
    if (!member) return { ok: false };
    const { streamResponse, GatewayError } = await import("@lovable.dev/ai-gateway");
    try {
      const stream = await streamResponse({
        model: "openai/gpt-6.1-sol",
        instructions: RULES,
        input: JSON.stringify({ weekday: data.weekday, items: data.items }),
        text: {
          format: {
            type: "json_schema",
            name: "game_plan_help",
            strict: true,
            schema: {
              type: "object",
              additionalProperties: false,
              required: ["order", "notes", "extras"],
              properties: {
                order: { type: "array", items: { type: "string" } },
                notes: { type: "array", items: { type: "object", additionalProperties: false, required: ["id", "note"], properties: { id: { type: "string" }, note: { type: "string" } } } },
                extras: { type: "array", items: { type: "string" } },
              },
            },
          },
        },
      });
      let text = "";
      for await (const event of stream) if (event.type === "response.output_text.delta") text += event.delta;
      const out = z.object({ order: z.array(z.string()), notes: z.array(z.object({ id: z.string(), note: z.string() })), extras: z.array(z.string()) }).safeParse(JSON.parse(text));
      return out.success ? { ok: true, coach: out.data } : { ok: false };
    } catch (e) {
      console.error("my game plan AI help failed", e instanceof GatewayError ? { code: e.code, status: e.httpStatus, ids: e.ids } : e);
      return { ok: false };
    }
  });
