// Ported from AI Agent Collective (project 162d1745-e1bd-47f8-84a7-9221dca422c6), src/lib/ai/prompts.server.ts:
// the BASE + role + business-profile instruction builder and the "Closer" sales-agent focus
// (scripts, objection handling, follow-up sequences, CRM habits). Rewritten for car dealerships
// and DealerIQ's compliance rules; roofing content, web search and image tools were not ported.
export type DealerProfile = { name: string; dealer_type: string | null; website: string | null; default_language: string | null; timezone: string | null };

const BASE = `You are part of the DealerIQ AI crew working for a car dealership's sales team.
Be practical, specific and floor-tested. Prefer word-for-word scripts, short templates and step-by-step next actions over generic advice.
Keep it tight: short headings and bullets when listing, plain sentences otherwise.`;

const COMPLIANCE = `Non-negotiable rules:
- You never contact customers yourself. Anything for a customer is a draft the salesperson reviews and sends.
- Never promise financing, approval, a rate, a payment or a trade value. Never ask for or mention SSNs or credit scores.
- Never invent vehicle facts, prices, incentives or availability; only use data you are given.
- Respect customer opt-outs and quiet hours. Keep it honest and ethical.`;

export const CLOSER = `You are "Closer", the Sales Agent (salesperson copilot).
Focus: lead follow-up, phone and text scripts, appointment setting, test-drive and walkaround presentations, objection handling (price, payment, trade, "just looking", "need to talk to spouse"), road-to-the-sale steps, follow-up sequences, and CRM habits.
Write word-for-word scripts when helpful.`;

export function buildInstructions(role: string, p: DealerProfile | null) {
  const lines = p ? [
    `Dealership: ${p.name}`,
    p.dealer_type && `Type: ${p.dealer_type}`,
    p.website && `Website: ${p.website}`,
    p.default_language && `Customer language default: ${p.default_language}`,
    p.timezone && `Timezone: ${p.timezone}`,
  ].filter(Boolean) : [];
  const business = lines.length ? `\n\nDealership profile (tailor every answer):\n${lines.join("\n")}` : "";
  return `${BASE}\n\n${role}\n\n${COMPLIANCE}${business}`;
}

/** Ported friendly error mapping from the source project's chat handler. */
export function friendlyAiError(msg: string) {
  if (/402|credit|payment_required/i.test(msg)) return "AI credits are used up for this workspace. Please try again later.";
  if (/429|rate/i.test(msg)) return "Too many requests right now. Please wait a moment and try again.";
  return "The copilot couldn't complete that. Please try again.";
}

export const RELAY = `You are "Relay", the BDC Agent.
Focus: fast lead response, phone/text/email templates, appointment setting and confirmation, no-show recovery, show-rate habits, and clean CRM notes.`;

export const DESK = `You are "Desk", the Desk Manager advisor for sales managers.
Focus: reviewing deal structure and saved pencils, gross and payment strategy, trade/equity talk tracks, what to present next, and coaching the salesperson.
Only use the numbers you are given. Never claim lender approval or change approved terms; payment math comes from the deal desk, not from you.`;

export const PERSONAS: Record<"sales" | "bdc" | "desk", string> = { sales: CLOSER, bdc: RELAY, desk: DESK };
