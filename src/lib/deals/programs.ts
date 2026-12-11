// Pure helpers for dealer-entered rates, rebates, incentives and protection products.
export type ProgramKind = "rebate" | "special_rate" | "incentive" | "free_item" | "guarantee" | "special";
export type Condition = "any" | "new" | "used" | "certified";
export type Program = {
  id: string; kind: ProgramKind; title: string; details: string | null; amount: number | null; apr_pct: number | null;
  term_min: number | null; term_max: number | null; vehicle_condition: Condition; applies_to: string | null;
  starts_on: string | null; ends_on: string | null; fine_print: string | null; active: boolean;
  min_credit_score?: number | null;
};
export type ProtectionProduct = {
  id: string; category: string; name: string; provider: string | null; coverage: string | null; term_months: number | null;
  mileage_limit: number | null; price_from: number | null; price_to: number | null; vehicle_condition: Condition; eligibility: string | null; active: boolean;
};

export const PROGRAM_KINDS: { value: ProgramKind; label: string }[] = [
  { value: "rebate", label: "Rebate" }, { value: "special_rate", label: "Special rate (APR)" }, { value: "incentive", label: "Incentive" },
  { value: "free_item", label: "Free item / giveaway" }, { value: "guarantee", label: "Guarantee" }, { value: "special", label: "Special" },
];
export const PROTECTION_CATEGORIES = [
  ["service_contract", "Extended warranty / service contract"], ["gap", "GAP"], ["tire_wheel", "Tire & wheel"], ["maintenance", "Prepaid maintenance"],
  ["appearance", "Appearance protection"], ["key", "Key replacement"], ["theft", "Theft protection"], ["other", "Other"],
] as const;

const day = (d: Date) => d.toISOString().slice(0, 10);

/** Active, in-date, and matching condition ("any" on either side matches). */
export function isProgramLive(p: Program, today: Date, condition: Condition = "any"): boolean {
  if (!p.active) return false;
  const t = day(today);
  if (p.starts_on && t < p.starts_on) return false;
  if (p.ends_on && t > p.ends_on) return false;
  return condition === "any" || p.vehicle_condition === "any" || p.vehicle_condition === condition;
}

/** A special-rate program that may be applied to a term; never guesses a rate. */
export function rateProgramFor(programs: Program[], id: string, termMonths: number, today: Date, condition: Condition = "any"): Program | null {
  const p = programs.find((x) => x.id === id);
  if (!p || p.kind !== "special_rate" || p.apr_pct == null || !isProgramLive(p, today, condition)) return null;
  if (p.term_min != null && termMonths < p.term_min) return null;
  if (p.term_max != null && termMonths > p.term_max) return null;
  return p;
}

const money = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

export function describeProgram(p: Program): string {
  const bits = [p.title];
  if (p.amount != null) bits.push(money(Number(p.amount)));
  if (p.apr_pct != null) bits.push(`${Number(p.apr_pct)}% APR`);
  if (p.term_min != null || p.term_max != null) bits.push(`${p.term_min ?? 12}-${p.term_max ?? 96} mo`);
  if (p.vehicle_condition !== "any") bits.push(p.vehicle_condition);
  if (p.applies_to) bits.push(`on ${p.applies_to}`);
  if (p.ends_on) bits.push(`ends ${p.ends_on}`);
  return bits.join(" · ");
}

export function describeProduct(p: ProtectionProduct): string {
  const bits = [p.name];
  if (p.provider) bits.push(p.provider);
  if (p.term_months) bits.push(`${p.term_months} mo`);
  if (p.mileage_limit) bits.push(`${p.mileage_limit.toLocaleString("en-US")} mi`);
  if (p.price_from != null || p.price_to != null) bits.push(`${p.price_from != null ? money(Number(p.price_from)) : "?"}–${p.price_to != null ? money(Number(p.price_to)) : "?"}`);
  return bits.join(" · ");
}
