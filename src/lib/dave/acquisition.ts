/** Customer-stated service vehicle discovery. No credit, equity, CPO or offer inference. */
export type WantedVehicle = { id: string; make: string; model: string; minYear: number; maxYear: number; maxMileage: number | null; active: boolean; reason: string };
export type ServiceVehicle = { year: number | null; make: string; model: string; mileage: number | null; trim: string };
export type AcquisitionRequest = { vehicle: ServiceVehicle; matches: string[]; intent: 'sale' | 'trade_or_sale'; finance: Record<string, string>; location: string; name: string; email: string; phone: string; consent: true };
export type ServiceMessage = { role: string; body: string };
export type AcquisitionPlan = { reply: string; request?: AcquisitionRequest };
export function wantedRules(config: unknown): WantedVehicle[] {
  if (!config || typeof config !== 'object' || !('wantedVehicles' in config) || !Array.isArray(config.wantedVehicles)) return [];
  return config.wantedVehicles.filter((x): x is WantedVehicle => !!x && typeof x === 'object' && typeof x.id === 'string' && typeof x.make === 'string' && typeof x.model === 'string' && Number.isInteger(x.minYear) && Number.isInteger(x.maxYear) && x.minYear >= 1900 && x.maxYear >= x.minYear && x.maxYear <= 2100 && (x.maxMileage === null || (Number.isInteger(x.maxMileage) && x.maxMileage >= 0)) && typeof x.active === 'boolean' && typeof x.reason === 'string').slice(0, 30);
}
export function wantedMatch(v: ServiceVehicle, rules: WantedVehicle[]) {
  const equal = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const candidates = rules.filter(r => r.active && equal(r.make, v.make) && (!r.model || equal(r.model, v.model)) && v.year !== null && v.year >= r.minYear && v.year <= r.maxYear);
  return { matched: candidates.filter(r => r.maxMileage === null || (v.mileage !== null && v.mileage <= r.maxMileage)), needsMileage: candidates.some(r => r.maxMileage !== null && v.mileage === null) };
}
export const serviceIntent = (s: string) => /\boil change\b|\b(?:in|here for|waiting (?:in|for))\s+(?:the\s+)?service\b|\bservice appointment\b/i.test(s);
const yes = (s: string) => /^(yes|yeah|yep|sure|please|okay|ok|go ahead)\b/i.test(s);
const skip = (s: string) => /^(skip|no|nope|not sure|unknown|don'?t know|prefer not|paid off|no loan)\b/i.test(s);
const FINANCE = [
  ['payment','What’s your current monthly payment? You can say skip.'],
  ['apr','Do you know your current APR? You can say skip.'],
  ['financed','When did you finance it? You can say skip.'],
  ['term','What was the original loan term? You can say skip.'],
  ['lender','Who is the lender? You can say skip.'],
  ['payoff','Do you know the estimated payoff? You can say skip.'],
] as const;
export function planAcquisition(messages: ServiceMessage[], rules: WantedVehicle[]): AcquisitionPlan | null {
  let started = false, declined = false, accepted = false, financeChoice: boolean | null = null, consent = false;
  const v: ServiceVehicle = { year: null, make: '', model: '', mileage: null, trim: '' };
  let mileageAnswered = false, trimAnswered = false, name = '', location = '', email = '', phone = '', previous = '', intent: AcquisitionRequest['intent'] = 'trade_or_sale';
  const finance: Record<string, string> = {}, answered = new Set<string>();
  for (const m of messages) {
    if (m.role !== 'customer' && m.role !== 'user') { previous = m.body; continue; }
    const s = m.body.trim();
    if (serviceIntent(s)) started = true;
    if (!started) { previous = ''; continue; }
    if (/\b(?:don'?t send|do not send|cancel|stop asking)\b/i.test(s)) { declined = true; consent = false; }
    const year = s.match(/\b(19\d{2}|20\d{2})\b/);
    if (year && (/what year.*vehicle/i.test(previous) || /\byear is\b/i.test(s))) v.year = Number(year[1]);
    if (/what make/i.test(previous) && !skip(s)) v.make = s.slice(0,60);
    if (/what model/i.test(previous) && !skip(s)) v.model = s.slice(0,60);
    const full = s.match(/\b(19\d{2}|20\d{2})\s+([a-z-]+)\s+([a-z0-9-]+)/i);
    if (full && !accepted) { v.year = Number(full[1]); v.make = full[2] ?? ''; v.model = full[3] ?? ''; }
    if (/how many miles/i.test(previous) || /\b(?:miles|mileage)\b/i.test(s)) {
      const n = s.match(/\b(\d[\d,]*(?:\.\d+)?)\s*(k)?\b/i);
      if (n) { const count=Number(n[1]?.replace(/,/g,''))*(n[2]?1000:1); if(Number.isInteger(count)&&count>=0&&count<=2000000){v.mileage=count;mileageAnswered=true;} }
      if (skip(s)) mileageAnswered = true;
    }
    if (/which trim/i.test(previous)) { trimAnswered = true; if (!skip(s)) v.trim = s.slice(0,60); }
    if (/would you consider trading|selling only|sell it without buying/i.test(previous)) {
      if (skip(s)) declined = true;
      if (yes(s) || /\b(?:sell|sale)[ -]?only\b|\bonly sell\b/i.test(s)) { accepted = true; declined = false; }
    }
    if (/\b(?:sell|sale)[ -]?only\b|\bonly sell\b|\bnot buying\b/i.test(s)) { intent = 'sale'; if(/sell|sale/i.test(s))accepted=true; }
    if (/optional loan details/i.test(previous)) financeChoice = !skip(s) && yes(s);
    if (/skip (?:all|finance|loan)|no loan|paid off/i.test(s)) financeChoice = false;
    for (const [key, question] of FINANCE) if (previous === question) { answered.add(key); if (!skip(s)) finance[key] = s.slice(0,120); }
    if (/what name/i.test(previous) && !skip(s)) name = s.slice(0,80);
    if (/where are you waiting/i.test(previous)) location = s.slice(0,160);
    email = s.match(/\b[^\s@]+@[^\s@]+\.[a-z]{2,}\b/i)?.[0] ?? email;
    if (/best email or phone/i.test(previous) || /\bphone[: ]/i.test(s)) phone=s.match(/(?:\+?\d[\d ()-]{6,}\d)/)?.[0] ?? phone;
    if (/may i share.*appraisal/i.test(previous) && yes(s)) consent = true;
    previous = '';
  }
  if (!started) return null;
  if(consent && /[?]|\b(?:tell me|show me|what features)\b/i.test(messages[messages.length-1]?.body??''))return null;
  if (declined) {
    const lastDave=[...messages].reverse().find(m=>m.role==='dave'||m.role==='assistant');
    if(lastDave?.body.includes('no pressure to trade or sell'))return null;
    return { reply: 'Absolutely—no pressure to trade or sell. We can leave it there. What would you like to know while you wait?' };
  }
  if (v.year === null) return { reply: 'Happy to help while you wait. What year is your vehicle?' };
  if (!v.make) return { reply: 'What make is your vehicle?' };
  if (!v.model) return { reply: 'What model is it?' };
  if (!mileageAnswered) return { reply: 'About how many miles are on it? You can say skip if you’re not sure.' };
  if (!trimAnswered) return { reply: 'Which trim is it, if you know? You can skip that.' };
  const match = wantedMatch(v,rules);
  if (!accepted) return { reply: (match.matched.length ? 'Your vehicle matches the dealership’s wanted list, so the team may be interested. That’s not an offer or CPO approval. ' : match.needsMileage ? 'The team would need the mileage to check the wanted-list criteria. ' : 'I don’t see a confirmed wanted-list match, but the team can review it. ') + 'Would you consider trading your vehicle or selling it to us if the numbers made sense?' };
  if (financeChoice === null) return { reply: 'Selling without buying is an option. Would you like to share optional loan details for the appraisal team? You can skip all of them—no credit pull.' };
  if (financeChoice) for (const [key, question] of FINANCE) if (!answered.has(key)) return { reply: question };
  if (!name) return { reply: 'What name should I give the appraisal team?' };
  if (!location) return { reply: 'Where are you waiting in the service area?' };
  if (!email && !phone) return { reply: 'What’s the best email or phone for the appraisal team? No marketing opt-in is needed.' };
  if (!consent) return { reply: 'May I share your vehicle details, waiting location and only the loan details you volunteered with the dealership appraisal team for a pending sale or trade review?' };
  return { reply: '', request: {vehicle:v,matches:match.matched.map(r=>r.id),intent,finance:financeChoice?finance:{},location,name,email,phone,consent:true} };
}
export const ACQUISITION_RULES = `SERVICE ACQUISITION: let the customer answer the dealer greeting before discovery. Ask year, make, model, mileage, useful trim one question at a time. An explicit wanted-list match means the dealer MAY be interested, not CPO eligibility or an offer. Loan discovery is permission-based and entirely skippable; no SSN/credit pull. Lender name (including Chase or Nissan finance), payment, APR and mileage never imply prime/subprime, creditworthiness, equity, approval, savings or ability to exit a loan. Only actual appraisal/payoff and a verified offer support those conclusions. Offer sale-only without a purchase. Do not fabricate customer demand or cross-dealer analytics. Never claim an acquisition handoff happened unless the execution tool confirmed it.`;