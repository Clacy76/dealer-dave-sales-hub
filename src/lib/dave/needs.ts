/**
 * Pure customer-needs memory for Dave. The customer's latest explicit needs override the scanned car.
 * Shared by text chat, card chat and the live voice relay so behavior stays identical.
 */
export type CustomerNeeds = { body: string | null; towLbs: number | null; towItem: string | null; minSeats: number | null };
export const emptyNeeds: CustomerNeeds = { body: null, towLbs: null, towItem: null, minSeats: null };

const TRUCK = /\b(pick-?up|truck|crew ?cab|super ?crew|double ?cab|quad ?cab|regular ?cab|f-?1[05]0|f-?250|f-?350|silverado|sierra|ram ?(?:1500|2500|3500)|tundra|tacoma|titan|ranger|colorado|canyon|frontier|gladiator|ridgeline|maverick|santa cruz)\b/i;
const BODY_WORDS: Record<string, RegExp> = {
  truck: TRUCK,
  suv: /\b(suv|sport utility|crossover)\b/i,
  sedan: /\bsedan\b/i,
  minivan: /\b(minivan|van)\b/i,
};

/** Body-style match tolerant of feed wording ("Pickup", "Crew Cab") and model names. */
export function matchesBody(body: string, v: { body: string | null; title: string }): boolean {
  const want = body.toLowerCase();
  const text = `${v.body ?? ''} ${v.title}`;
  const re = BODY_WORDS[want];
  return re ? re.test(text) : text.toLowerCase().includes(want);
}

function num(s: string, k?: string) { return Number(s.replace(/,/g, '')) * (k ? 1000 : 1); }

/** Folds one customer message into remembered needs; explicit revisions replace or clear earlier ones. */
export function updateNeeds(message: string, prev: CustomerNeeds = emptyNeeds): CustomerNeeds {
  const n = { ...prev }, m = message.toLowerCase();
  if (/\b(clear filters|start over|forget (?:all|everything))\b/.test(m)) return { ...emptyNeeds };
  // Revisions: "don't need to tow anymore", "no towing", "actually an SUV is fine".
  if (/\b(?:don'?t|do not|no longer|won'?t)\s+(?:need|have)\s+to\s+tow\b|\bno (?:more )?towing\b|\bnot towing\b/.test(m)) { n.towLbs = null; n.towItem = null; }
  if (/\b(?:doesn'?t|does not|don'?t) (?:have|need) to be a (?:truck|pickup)\b|\bnot a truck\b|\bno truck\b/.test(m)) n.body = null;
  const body = m.match(/\b(truck|pickup|suv|sedan|minivan)s?\b/);
  if (body?.[1] && !/\b(?:not|no|doesn'?t|don'?t)\b[^.]{0,20}\b(truck|pickup|suv|sedan|minivan)/.test(m)) n.body = body[1] === 'pickup' ? 'truck' : body[1];
  const tow = m.match(/\btow(?:ing)?\b[^.\d]{0,30}?(\d[\d,]*(?:\.\d+)?)\s*(k)?\s*(?:lbs?|pounds?|#)?/) ?? m.match(/(\d[\d,]*(?:\.\d+)?)\s*(k)?\s*(?:lbs?|pounds?)\b[^.]{0,30}\btow/);
  if (tow?.[1]) { const v = num(tow[1], tow[2]); if (v >= 500 && v <= 40000) n.towLbs = v; }
  const item = m.match(/\b(camper|travel trailer|fifth[- ]wheel|5th wheel|boat|horse trailer|car hauler|equipment trailer|utility trailer|trailer)\b/);
  if (item?.[1]) n.towItem = item[1];
  const seats = m.match(/\b(\d+)\s*(?:seats|passengers|people|riders)\b/);
  if (seats?.[1]) n.minSeats = Number(seats[1]);
  return n;
}

export function needsFromMessages(messages: { role: string; body: string }[]): CustomerNeeds {
  return messages.filter(x => x.role === 'customer' || x.role === 'user').reduce((n, x) => updateNeeds(x.body, n), { ...emptyNeeds });
}

export type Fit = 'fits' | 'verify' | 'mismatch';
/** Towing is never verified from model/trim generalizations: a truck that may tow is 'verify', not 'fits'. */
export function vehicleFit(v: { title: string; body: string | null; seats?: number | null }, n: CustomerNeeds): Fit {
  if (n.body && !matchesBody(n.body, v)) return 'mismatch';
  if (n.minSeats && v.seats != null && v.seats < n.minSeats) return 'mismatch';
  // Above ~9,000 lb no SUV in the allowlist is a realistic candidate; only trucks stay 'verify'.
  const towSuv = /\b(suburban|tahoe|yukon|expedition|sequoia|armada|durango|grand cherokee|wagoneer|navigator|escalade)\b/i;
  if (n.towLbs && !matchesBody('truck', v) && (n.towLbs > 9000 || !towSuv.test(v.title))) return 'mismatch';
  if (n.towLbs || (n.minSeats && v.seats == null)) return 'verify';
  return 'fits';
}

/** Context block injected into every Dave model call (text and voice). */
export function needsContext(n: CustomerNeeds, active: { title: string; body: string | null; seats?: number | null } | null, shopping: { title: string; body: string | null; seats?: number | null }[], lookupOk: boolean) {
  const has = n.body || n.towLbs || n.minSeats;
  return {
    hardRequirements: has ? n : null,
    activeVehicleFit: has && active ? vehicleFit(active, n) : null,
    inventoryLookup: lookupOk ? 'succeeded' : 'failed',
    candidates: lookupOk ? shopping.map(v => ({ title: v.title, fit: has ? vehicleFit(v, n) : 'fits' })).filter(c => c.fit !== 'mismatch') : [],
  };
}

export const NEEDS_RULES = `NEEDS (overrides the scanned car): NEEDS.hardRequirements are the shopper's latest explicit requirements (body style, towing weight, seats) remembered across turns; they apply to every future recommendation until the shopper revises them. If NEEDS.activeVehicleFit is "mismatch", say so in one short clause right away (e.g. "The Regal is a sedan, so it's not the right fit for towing 10,000 pounds") and stop pitching it; never steer them back to it. Recommend only NEEDS.candidates, by name. Candidates with fit "verify" are possibilities only: say towing capacity depends on the exact engine, axle ratio, cab/bed and tow package and must be confirmed for that specific truck; never promise any towing or payload figure from model or trim generalizations. If NEEDS.inventoryLookup is "failed", say you couldn't check inventory right now and never claim anything is in stock. If candidates is empty after a successful lookup, say honestly you don't see a match on the lot right now and offer that they can tap "Talk to the team" to have someone check incoming or similar inventory; never say a handoff or request already happened. For towing, ask at most one natural question (what they tow and whether 10,000 lbs is the loaded weight) while still showing candidates. The shopper may change cars or requirements freely.`;
