// Pre-fill for the "Set up a dealership" form from a registration link.
// Values are suggestions only: nothing is created until the signed-in user submits.
export type SetupPrefill = { setup: boolean; dealer: string | undefined; dealerType: "independent" | "franchise" | "group_store" | undefined; phone: string | undefined; website: string | undefined; city: string | undefined; state: string | undefined };
const TYPES = ["independent", "franchise", "group_store"] as const;
const clean = (v: unknown, max: number) => {
  if (typeof v !== "string" && typeof v !== "number") return undefined;
  const s = String(v).replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
  return s || undefined;
};
export function parseSetupPrefill(q: Record<string, unknown>): SetupPrefill {
  const t = clean(q["dealer_type"], 20);
  const site = clean(q["website"], 200);
  const st = clean(q["state"], 10)?.toUpperCase();
  return {
    setup: q["setup"] === true || q["setup"] === "1" || q["setup"] === "true" || q["setup"] === 1,
    dealer: clean(q["dealer"], 120),
    dealerType: TYPES.find((x) => x === t),
    phone: clean(q["phone"], 30)?.replace(/[^\d+()\-. ]/g, "") || undefined,
    website: site && /^https:\/\/[^\s]+$/i.test(site) ? site : undefined,
    city: clean(q["city"], 80),
    state: st && /^[A-Z]{2}$/.test(st) ? st : undefined,
  };
}
