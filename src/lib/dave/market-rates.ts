/**
 * Educational national market-average APRs. Illustration only: never qualification, a dealer offer,
 * a rate floor/ceiling, a lender decision, or a basis for underwriting or routing.
 * Source: Experian State of the Automotive Finance Market Q3 2026, pp. 3 and 46.
 */
export const MARKET_RATES = {
  period: "Q3 2026",
  source: "Experian State of the Automotive Finance Market, Q3 2026 (pp. 3, 46)",
  sourceUrl: "https://www.experian.com/content/dam/noindex/na/us/automotive/finance-trends/2026/experian-safm-q3-2026.pdf",
  model: "VantageScore 4.0",
  bands: [
    { min: 300, max: 500, newApr: 16.31, usedApr: 21.54 },
    { min: 501, max: 600, newApr: 13.69, usedApr: 19.04 },
    { min: 601, max: 660, newApr: 9.87, usedApr: 13.95 },
    { min: 661, max: 780, newApr: 6.2, usedApr: 8.85 },
    { min: 781, max: 850, newApr: 4.37, usedApr: 6.36 },
  ],
} as const;
export type MarketBand = (typeof MARKET_RATES.bands)[number];
type L = "en" | "es";

export const FINANCE_PREFIX: Record<L, string> = {
  en: "With approved credit. This is not final approval.",
  es: "Con crédito aprobado. Esto no es una aprobación final.",
};
export const bandFor = (score: number): MarketBand | null => MARKET_RATES.bands.find((b) => score >= b.min && score <= b.max) ?? null;
const pct = (n: number) => `${n.toFixed(2)}%`;
const range = (b: MarketBand) => `${b.min}–${b.max}`;

export type ScoreModel = "beacon" | "fico" | "vantage" | "unknown";
export type ScoreParse = { kind: "score"; score: number; model: ScoreModel } | { kind: "ambiguous" } | { kind: "unknown_score" } | { kind: "none" };

/** Self-reported approximate score in this one message only; never stored as a field. */
export function parseSelfReportedScore(message: string): ScoreParse {
  const m = message.toLowerCase();
  if (/\b(don'?t know|not sure|no idea|unknown|no s[eé]|no lo s[eé])\b.*\b(score|credit|puntaje|cr[eé]dito)\b|\b(score|credit|puntaje)\b.*\b(don'?t know|not sure|no idea|no s[eé])\b/.test(m)) return { kind: "unknown_score" };
  const model: ScoreModel = /beacon/.test(m) ? "beacon" : /fico/.test(m) ? "fico" : /vantage/.test(m) ? "vantage" : "unknown";
  const ctx = /\b(score|credit|beacon|fico|vantage|puntaje|cr[eé]dito)\b/.test(m);
  if (!ctx) return { kind: "none" };
  if (/\b\d{3}\s*(?:-|–|to|or|a|o)\s*\d{3}\b/.test(m) || /\b\d{3}(?:\.\d+)\b/.test(m) || /\b\d{3}s\b/.test(m)) return { kind: "ambiguous" };
  const nums = [...m.matchAll(/(?<![\d$.,])(\d{3,4})(?![\d,%k])/g)].map((x) => Number(x[1])).filter((n) => n >= 100 && n <= 999);
  if (nums.length !== 1) return nums.length ? { kind: "ambiguous" } : { kind: "none" };
  const score = nums[0]!;
  if (!Number.isInteger(score) || score < 300 || score > 850) return { kind: "ambiguous" };
  return { kind: "score", score, model };
}
export const wantsRateContext = (message: string) => /\b(apr|interest rate|what rate|rates?\b.*(score|credit)|average rate|tasa|inter[eé]s)\b/i.test(message);
export function conditionFrom(message: string): "new" | "used" | null {
  const m = message.toLowerCase();
  const n = /\b(new|nuevo|nueva)\b/.test(m), u = /\b(used|pre-?owned|usado|usada|certified)\b/.test(m);
  return n === u ? null : n ? "new" : "used";
}
const MODEL: Record<L, Record<ScoreModel, string>> = {
  en: { beacon: "Your Beacon score", fico: "Your FICO score", vantage: "Your score", unknown: "The score you shared" },
  es: { beacon: "Su puntaje Beacon", fico: "Su puntaje FICO", vantage: "Su puntaje", unknown: "El puntaje que compartió" },
};

export function marketRateReply(i: { score: ScoreParse; condition: "new" | "used" | null; language: L }): string {
  const es = i.language === "es", P = FINANCE_PREFIX[i.language], per = MARKET_RATES.period;
  if (i.score.kind === "ambiguous") return es ? "Para darle contexto, ¿me confirma un solo número aproximado entre 300 y 850? Es opcional." : "To give context, could you confirm one approximate whole number between 300 and 850? It's optional.";
  if (i.score.kind === "none") return es ? "Puedo darle contexto de tasas promedio nacionales. Si quiere, comparta un puntaje aproximado (opcional), o puedo mostrarle la tabla general. ¿Es un auto nuevo o usado?" : "I can share national average rate context. If you'd like, share an approximate score (optional), or I can show the general table. Is this a new or used car?";
  if (i.score.kind === "unknown_score") return marketTable(i.language);
  const b = bandFor(i.score.score)!;
  const which = (c: "new" | "used") => es
    ? `el promedio nacional para autos ${c === "new" ? "nuevos" : "usados"} fue ${pct(c === "new" ? b.newApr : b.usedApr)} APR para la banda VantageScore ${range(b)} en ${per}`
    : `the national ${c}-car average was ${pct(c === "new" ? b.newApr : b.usedApr)} APR for the ${range(b)} VantageScore band in ${per}`;
  const body = i.condition ? which(i.condition) : es ? `${which("new")}, y ${which("used")}` : `${which("new")}, and ${which("used")}`;
  const model = es
    ? `${MODEL.es[i.score.model]} puede ser diferente del puntaje que use un prestamista. Su APR real podría ser mayor o menor.`
    : `${MODEL.en[i.score.model]} may differ from the score a lender uses. Your actual APR could be higher or lower.`;
  return `${P} ${es ? "Como referencia," : "For context,"} ${body}. ${model}`;
}
export function marketTable(language: L): string {
  const es = language === "es";
  const rows = MARKET_RATES.bands.map((b) => `${range(b)}: ${es ? "nuevo" : "new"} ${pct(b.newApr)} / ${es ? "usado" : "used"} ${pct(b.usedApr)}`).join("; ");
  return `${FINANCE_PREFIX[language]} ${es ? `Promedios nacionales de APR, ${MARKET_RATES.period}, por banda VantageScore 4.0` : `National average APRs, ${MARKET_RATES.period}, by VantageScore 4.0 band`}: ${rows}. ${es ? "Solo es educativo; no es una oferta ni su tasa. Su APR real podría ser mayor o menor." : "Educational only; not an offer or your rate. Your actual APR could be higher or lower."}`;
}
