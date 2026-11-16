/** Conservative per-call credit estimates, from measured gateway logs (Nov 2026):
 * text answers 0.003-0.13, spoken chunks 0.005-0.023, live voice ~0.2 per minute.
 * Live is reserved up front for ~5 minutes. These are estimates, not billing. */
export const DAVE_COST_ESTIMATE = { text: 0.1, tts: 0.025, live: 1.0 } as const;
export type DaveAiKind = keyof typeof DAVE_COST_ESTIMATE;
export type BudgetVerdict = "ok" | "warn" | "capped";

/** Mirrors dave_budget_admit for tests and UI. null cap = no cap. */
export function budgetVerdict(spent: number, est: number, cap: number | null, warnPct: number): BudgetVerdict {
  if (cap === null) return "ok";
  if (spent + est > cap) return "capped";
  return spent + est >= (cap * warnPct) / 100 ? "warn" : "ok";
}
/** Hourly limiter kind used by public_ai_admit. */
export const hourlyKind = (k: DaveAiKind): "text" | "voice" => (k === "text" ? "text" : "voice");
