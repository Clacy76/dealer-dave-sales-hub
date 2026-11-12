import { chooseLanguage, type LangCode } from "./languages";
import { wantedRules, type WantedVehicle } from './acquisition';
/** Pure Road-to-the-Sale rules for customer-facing Dave: config, fact extraction, stage choice, safe replies. No I/O. */
export type StageKey = "greet" | "discovery" | "vehicle" | "trade" | "payment" | "objections" | "test_drive" | "contact" | "handoff";
export type StageCfg = { key: StageKey; enabled: boolean; template: string; templateEs?: string };
export type AgentConfig = {
  displayName: string; greeting: string; tone: "friendly" | "professional" | "energetic" | "calm";
  length: "short" | "medium" | "detailed"; language: LangCode; bilingual: boolean; voiceId: string | null;
  disclosure: string; stages: StageCfg[];
  /** Languages customers may use; bilingual = auto-detect and switch among these. */
  languages?: LangCode[]; greetings?: Partial<Record<LangCode, string>>;
  agingThresholdDays?: number;
  wantedVehicles?: WantedVehicle[];
};
export const REQUIRED: StageKey[] = ["greet", "vehicle", "handoff"];
export const STAGE_LABEL: Record<StageKey, string> = {
  greet: "Greet & identify vehicle", discovery: "Discovery / needs", vehicle: "Vehicle presentation", trade: "Trade-in (optional)",
  payment: "Cash / finance / lease preference", objections: "Objection handling", test_drive: "Test drive invitation",
  contact: "Contact info with consent", handoff: "Salesperson handoff",
};
const T: Record<StageKey, [string, string]> = {
  greet: ["{greeting} I'm {name}, {dealer}'s AI assistant. I see you're looking at the {vehicle}. What brought you to it?", "{greeting} Soy {name}, el asistente de IA de {dealer}. Veo que está viendo el {vehicle}. ¿Qué le llamó la atención?"],
  discovery: ["Got it. What matters most to you in your next vehicle — space, fuel economy, features, or budget?", "Entendido. ¿Qué es lo más importante para usted — espacio, consumo de gasolina, equipamiento o presupuesto?"],
  vehicle: ["Here's what our records show for this one: {facts}. Want me to check anything specific?", "Esto es lo que muestran nuestros registros: {facts}. ¿Quiere que revise algo en particular?"],
  trade: ["Do you have a vehicle you're thinking of trading in? Totally optional — if so, the year, make, model and mileage help our team.", "¿Tiene un vehículo para dar a cambio? Es opcional — si es así, el año, marca, modelo y millaje ayudan a nuestro equipo."],
  payment: ["Are you leaning toward paying cash, financing, or leasing? Our finance team handles the details — I can't quote rates or approvals.", "¿Piensa pagar de contado, financiar o arrendar? Nuestro equipo de finanzas se encarga de los detalles — no puedo cotizar tasas ni aprobaciones."],
  objections: ["That's a fair concern. I'll make sure a salesperson goes over it with you directly so you get accurate answers.", "Es una preocupación válida. Me aseguraré de que un vendedor lo revise con usted para darle respuestas exactas."],
  test_drive: ["Would you like to take it for a test drive? Times we're open: {slots}. A salesperson will confirm the exact time with you.", "¿Le gustaría hacer una prueba de manejo? Horario disponible: {slots}. Un vendedor le confirmará la hora exacta."],
  contact: ["So a salesperson can follow up, what's the best phone or email — and is it OK for us to text or email you about this vehicle?", "Para que un vendedor le dé seguimiento, ¿cuál es su mejor teléfono o correo — y está bien que le enviemos mensajes o correos sobre este vehículo?"],
  handoff: ["Thanks! I'm handing you to a salesperson now with everything we discussed, so you won't need to repeat yourself.", "¡Gracias! Le paso con un vendedor ahora con todo lo que hablamos, para que no tenga que repetir nada."],
};
export function defaultConfig(dealerName = "our dealership"): AgentConfig {
  return {
    displayName: "Dave", greeting: `Hi! Thanks for checking out ${dealerName}.`, tone: "friendly", length: "short", language: "en", bilingual: true, voiceId: null,
    disclosure: "You're chatting with an AI assistant. A real salesperson is available anytime — just ask.",
    stages: (Object.keys(T) as StageKey[]).map((k) => ({ key: k, enabled: true, template: T[k][0], templateEs: T[k][1] })),
  };
}
export function validateConfig(c: AgentConfig): string[] {
  const e: string[] = [];
  if(c.wantedVehicles && (c.wantedVehicles.length>30||wantedRules(c).length!==c.wantedVehicles.length))e.push('Wanted vehicle criteria must have valid make/model, year and mileage bounds.');
  if (c.agingThresholdDays !== undefined && (!Number.isInteger(c.agingThresholdDays) || c.agingThresholdDays < 1 || c.agingThresholdDays > 730)) e.push('Aging threshold must be 1–730 days.');
  if (!c.displayName.trim()) e.push("Display name is required.");
  if (!/\b(AI|artificial|automated|bot|IA)\b/i.test(c.disclosure)) e.push("The disclosure must tell customers they're talking to an AI.");
  for (const k of REQUIRED) if (!c.stages.find((s) => s.key === k)?.enabled) e.push(`"${STAGE_LABEL[k]}" can't be turned off.`);
  if (c.stages[0]?.key !== "greet" || c.stages.at(-1)?.key !== "handoff") e.push("Greeting must be first and handoff last.");
  const banned = /\b(approved|pre-?approved|guarantee[ds]?|\d+(\.\d+)?\s?%|apr of|per month|\/mo|no credit check)\b/i;
  for (const s of c.stages) if (banned.test(s.template) || banned.test(s.templateEs ?? "")) e.push(`"${STAGE_LABEL[s.key]}" template makes a financing or payment claim.`);
  return e;
}

export type Facts = {
  needs?: string; trade?: { year?: number; make?: string; model?: string; mileage?: number; payoff?: number; raw: string };
  payment?: "cash" | "finance" | "lease"; testDrive?: { wanted: boolean; when?: string }; objection?: string;
  phone?: string; email?: string; firstName?: string; contactConsent?: boolean; humanRequested?: boolean;
  asked?: Partial<Record<StageKey, number>>;
};
export type State = { stage: StageKey; language: LangCode; languageSource?: "default" | "auto" | "customer"; facts: Facts; declined: StageKey[]; completed: Partial<Record<StageKey, string>> };

const MAKES = ["toyota", "honda", "ford", "chevrolet", "chevy", "nissan", "hyundai", "kia", "jeep", "ram", "gmc", "dodge", "subaru", "mazda", "volkswagen", "vw", "bmw", "mercedes", "audi", "lexus", "acura", "tesla", "buick", "cadillac", "volvo", "mitsubishi", "infiniti", "chrysler", "lincoln"];
const num = (s: string) => { const k = /k$/i.test(s); const n = Number(s.replace(/[^\d.]/g, "")); return Math.round(k ? n * 1000 : n); };
export const isSpanish = (m: string) => /\b(hola|gracias|quiero|tengo|carro|coche|prueba|manejo|cuánto|puedo|usted|sí|mañana|hablar|vendedor|precio)\b/i.test(m);

/** Extracts only what the customer actually said. Never infers values. */
export function extract(msg: string, st: State): { facts: Facts; declinedNow: StageKey[]; intents: { human: boolean; testDrive: boolean; objection: boolean } } {
  const m = msg.trim(); const f: Facts = {}; const declinedNow: StageKey[] = [];
  const human = /(人工|真人|销售员|銷售|同事|nhân viên|người thật|इंसान|सेल्समैन|انسان|سیلز|ਇਨਸਾਨ|ਸੇਲਜ਼|شخص حقيقي|موظف|مندوب|상담원|직원|사람과|une personne|un vendeur|conseiller)/i.test(m) || /\b(human|real person|sales ?person|salesman|representative|talk to (someone|a person)|agent|persona real|hablar con (alguien|una persona)|vendedor)\b/i.test(m);
  if (human) f.humanRequested = true;
  const declineGeneric = /\b(rather not|prefer not|skip|no thanks|not now|none of your|prefiero no|no gracias)\b/i.test(m);
  // Trade
  const noTrade = /\b(no trade|not trading|nothing to trade|don'?t have a trade|no tengo (carro|coche|vehículo)|sin intercambio)\b/i.test(m) || (st.stage === "trade" && /^(no|nope|nah)\b/i.test(m));
  if (noTrade) declinedNow.push("trade");
  else {
    const year = m.match(/\b(19[89]\d|20[0-3]\d)\b/);
    const make = MAKES.find((x) => new RegExp(`\\b${x}\\b`, "i").test(m));
    const miles = m.match(/(\d[\d,.]*\s?k?)\s*(miles|mi\b|millas)/i);
    const payoff = m.match(/(owe|payoff|pay ?off|debo)\D{0,20}\$?\s?(\d[\d,.]*\s?k?)/i);
    const tradeCtx = st.stage === "trade" || /\b(trade|trade-in|intercambio|a cambio)\b/i.test(m);
    if (tradeCtx && (year || make || miles || payoff)) {
      let model: string | undefined;
      if (make) { const after = m.slice(m.toLowerCase().indexOf(make) + make.length).trim().split(/[\s,.]+/)[0]; if (after && /^[a-z0-9-]{2,}$/i.test(after) && !/^(with|con|and|y)$/i.test(after)) model = after; }
      f.trade = { raw: m.slice(0, 300), ...(year ? { year: Number(year[1]) } : {}), ...(make ? { make } : {}), ...(model ? { model } : {}), ...(miles ? { mileage: num(miles[1]!) } : {}), ...(payoff ? { payoff: num(payoff[2]!) } : {}) };
    } else if (st.stage === "trade" && declineGeneric) declinedNow.push("trade");
  }
  // Payment preference
  const pay = m.match(/\b(cash|contado|finance|financing|financiar|lease|leasing|arrendar|arrendamiento)\b/i)?.[1]?.toLowerCase();
  if (pay) f.payment = /cash|contado/.test(pay) ? "cash" : /lease|arrend/.test(pay) ? "lease" : "finance";
  else if (st.stage === "payment" && (declineGeneric || /not sure|don'?t know|no sé/i.test(m))) declinedNow.push("payment");
  // Test drive
  const td = /\b(test ?drive|drive it|come (in|by)|see it in person|prueba de manejo|manejarlo|ir a verlo)\b/i.test(m) || (st.stage === "test_drive" && /^(yes|yeah|sure|ok|sí|si|claro)\b/i.test(m));
  const when = m.match(/\b(today|tonight|tomorrow|this weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday|hoy|mañana|sábado|domingo)\b(\s+(at|around|a las)\s+\d{1,2}(:\d\d)?\s?(am|pm)?)?/i)?.[0];
  if (td) f.testDrive = { wanted: true, ...(when ? { when } : {}) };
  else if (st.stage === "test_drive" && (/^(no|not yet|nah)\b/i.test(m) || declineGeneric)) declinedNow.push("test_drive");
  // Objection
  const obj = m.match(/\b(too (expensive|high|much)|price is high|out of my budget|think about it|just looking|muy caro|lo voy a pensar|solo estoy viendo)\b/i)?.[0];
  if (obj) f.objection = obj;
  // Contact + consent
  const phone = m.match(/(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/)?.[0];
  const email = m.match(/[\w.+-]+@[\w-]+\.[\w.]+/)?.[0];
  if (phone) f.phone = phone.trim(); if (email) f.email = email.toLowerCase();
  const name = m.match(/\b(my name is|i'?m|this is|me llamo|soy)\s+([A-Z][a-zà-ú]+)/)?.[2];
  if (name && !/^(looking|interested|just|not|good|fine)$/i.test(name)) f.firstName = name;
  if ((phone || email) && /\b(yes|ok|okay|sure|please|go ahead|that'?s fine|sí|si|claro|de acuerdo|puede)\b/i.test(m)) f.contactConsent = true;
  if (st.stage === "contact" && !phone && !email && (declineGeneric || /^(no|nope)\b/i.test(m))) declinedNow.push("contact");
  // Discovery: keep the customer's own words.
  if (st.stage === "discovery" || st.stage === "greet") if (!human && m.length > 3) f.needs = [st.facts.needs, m.slice(0, 200)].filter(Boolean).join(" | ");
  if (declineGeneric && !declinedNow.length && !["greet", "vehicle", "handoff"].includes(st.stage)) declinedNow.push(st.stage);
  return { facts: f, declinedNow, intents: { human, testDrive: td, objection: !!obj } };
}

const ANSWERED: Partial<Record<StageKey, (f: Facts) => boolean>> = {
  trade: (f) => !!f.trade, payment: (f) => !!f.payment, test_drive: (f) => !!f.testDrive, contact: (f) => !!(f.phone || f.email), discovery: (f) => !!f.needs,
};

/** Applies a customer turn: merges facts, completes the asked stage (answered or not, so it's never re-asked), picks the next stage. */
export function advance(cfg: AgentConfig, st: State, msg: string, now = new Date().toISOString()): State & { reason: string } {
  const x = extract(msg, st);
  const facts: Facts = { ...st.facts, ...x.facts, ...(x.facts.trade ? { trade: { ...st.facts.trade, ...x.facts.trade } } : {}), ...(x.facts.testDrive ? { testDrive: { ...st.facts.testDrive, ...x.facts.testDrive } } : {}) };
  const declined = [...new Set([...st.declined, ...x.declinedNow])];
  const completed = { ...st.completed };
  for (const [k, ok] of Object.entries(ANSWERED)) if (ok!(facts)) completed[k as StageKey] ??= now;
  // Stages without a specific answer complete once the customer replies; question stages get one more try, then count as declined.
  const check = ANSWERED[st.stage];
  if (!check) completed[st.stage] ??= now;
  else if (!completed[st.stage] && !declined.includes(st.stage)) {
    const asked = { ...(facts.asked ?? {}) }; asked[st.stage] = (asked[st.stage] ?? 0) + 1; facts.asked = asked;
    if (asked[st.stage]! >= 2) declined.push(st.stage);
  }
  const enabledLangs = cfg.languages?.length ? cfg.languages : (["en", "es"] as LangCode[]);
  const pick = chooseLanguage(st.language, st.languageSource ?? "default", msg, enabledLangs, cfg.bilingual);
  const language = cfg.bilingual || st.languageSource === "customer" ? pick.code : cfg.language;
  const languageSource = pick.switched ? "auto" as const : st.languageSource;
  const enabled = cfg.stages.filter((s) => s.enabled).map((s) => s.key);
  const open = (k: StageKey) => enabled.includes(k) && !completed[k] && !declined.includes(k);
  let stage: StageKey; let reason: string;
  if (x.intents.human) { stage = "handoff"; reason = "Customer asked for a person"; }
  else if (x.intents.objection && open("objections")) { stage = "objections"; reason = "Customer raised a concern"; }
  else if (x.intents.testDrive && enabled.includes("test_drive") && !st.completed.test_drive && st.stage !== "test_drive") { stage = "test_drive"; reason = "Customer wants a test drive"; }
  else if (x.intents.testDrive && open("contact")) { stage = "contact"; reason = "Test drive requested — need contact to confirm"; }
  else { stage = enabled.find((k) => k !== "objections" && open(k)) ?? "handoff"; reason = stage === "handoff" ? "All steps done" : "Next open step"; }
  return { stage, language, ...(languageSource ? { languageSource } : {}), facts, declined, completed, reason };
}

export function nextAction(st: State): string {
  const f = st.facts;
  if (f.humanRequested) return "Customer asked for a person — claim the handoff now.";
  if (f.testDrive?.wanted) return `Confirm a test drive${f.testDrive.when ? ` (customer said: ${f.testDrive.when})` : ""} — not booked until a salesperson confirms.`;
  if (f.trade) return "Review trade details; appraise in person (Dave gives no trade value).";
  if (f.objection) return `Address concern: "${f.objection}".`;
  if (!f.phone && !f.email) return "No contact info yet — keep Dave going or wait for customer.";
  return "Follow up with the customer.";
}

export type VehicleFacts = { title: string; vin?: string | null; stock?: string | null; trim?: string | null; mileage?: number | null; price?: number | null; color?: string | null; engine?: string | null; drivetrain?: string | null; verified: boolean };
export function factsLine(v: VehicleFacts | null, lang: LangCode): string {
  if (!v) return lang === "es" ? "no tengo datos de este vehículo; un vendedor los confirmará" : "I don't have details on this vehicle — a salesperson will confirm them";
  const p: string[] = [v.title];
  if (v.trim) p.push(`${v.trim} trim`); if (v.color) p.push(v.color); if (v.mileage != null) p.push(`${v.mileage.toLocaleString("en-US")} miles`);
  if (v.engine) p.push(v.engine); if (v.drivetrain) p.push(v.drivetrain);
  if (v.price != null) p.push(`listed at $${v.price.toLocaleString("en-US")}`);
  if (v.vin) p.push(`VIN ${v.vin}`); if (v.stock) p.push(`stock #${v.stock}`);
  let s = p.join(", ");
  if (!v.verified) s += lang === "es" ? " (especificaciones por confirmar)" : " (specs not yet verified — a salesperson will confirm)";
  return s;
}

export function baseReply(cfg: AgentConfig, st: State, ctx: { dealer: string; vehicle: VehicleFacts | null; slots: string }, first: boolean): string {
  const s = cfg.stages.find((x) => x.key === st.stage)!;
  const tpl = st.language === "es" ? s.templateEs || T[st.stage][1] : s.template;
  const greeting = cfg.greetings?.[st.language] ?? (st.language === "es" || st.language === "en" ? cfg.greeting : cfg.greeting);
  let out = tpl.replace(/\{greeting\}/g, greeting).replace(/\{name\}/g, cfg.displayName).replace(/\{dealer\}/g, ctx.dealer)
    .replace(/\{vehicle\}/g, ctx.vehicle?.title ?? (st.language === "es" ? "vehículo" : "vehicle")).replace(/\{facts\}/g, factsLine(ctx.vehicle, st.language))
    .replace(/\{slots\}/g, ctx.slots || (st.language === "es" ? "un vendedor le dará opciones" : "a salesperson will offer times"));
  if (st.stage === "handoff" && st.facts.humanRequested) out = st.language === "es" ? "Claro, le comunico con una persona ahora mismo con todo el contexto." : "Absolutely — connecting you with a real person now, with everything we've discussed.";
  if (first) out = `${cfg.disclosure} ${out}`;
  return out.trim();
}

/** Rejects AI wording that adds numbers, money, rates or approvals not present in the safe base reply. */
export function safeRewrite(base: string, candidate: string | null | undefined, customerMsg = ""): string {
  if (!candidate?.trim()) return base;
  const nums = (s: string) => new Set((s.match(/\d[\d,.]*/g) ?? []).map((n) => n.replace(/[,.]$/, "")));
  const allowed = new Set([...nums(base), ...nums(customerMsg)]);
  for (const n of nums(candidate)) if (!allowed.has(n)) return base;
  if (/\b(approved|pre-?approved|guarantee|apr|interest rate|per month|\/mo|trade(-in)? (is )?worth|we('| wi)ll give you|booked|confirmed for)\b/i.test(candidate)) return base;
  return candidate.trim();
}

/** Open business-hour windows (next 3 open days) from a location's hours. Requests only; never a booking. */
export function openSlots(hours: Record<string, string>, now: Date, tz: string): string {
  const days = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]; const out: string[] = [];
  for (let i = 0; i < 7 && out.length < 3; i++) {
    const d = new Date(now.getTime() + i * 864e5);
    const wd = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(d).toLowerCase().slice(0, 3);
    const h = hours[wd]; if (!h || h === "closed") continue;
    const label = i === 0 ? "today" : i === 1 ? "tomorrow" : new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long" }).format(d);
    out.push(`${label} ${h}`); void days;
  }
  return out.join("; ");
}
