/** Customer languages for Dave: detection, display direction and speech-support facts. Pure, no I/O. */
export type LangCode = "en" | "es" | "zh-CN" | "yue" | "vi" | "hi" | "ur" | "pa" | "ar" | "ko" | "fr";
export type Lang = { code: LangCode; english: string; native: string; dir: "ltr" | "rtl"; reviewedTemplates: boolean };

export const LANGS: Lang[] = [
  { code: "en", english: "English", native: "English", dir: "ltr", reviewedTemplates: true },
  { code: "es", english: "Spanish", native: "Español", dir: "ltr", reviewedTemplates: true },
  { code: "zh-CN", english: "Mandarin (Simplified Chinese)", native: "中文（普通话）", dir: "ltr", reviewedTemplates: false },
  { code: "yue", english: "Cantonese (Traditional Chinese)", native: "廣東話", dir: "ltr", reviewedTemplates: false },
  { code: "vi", english: "Vietnamese", native: "Tiếng Việt", dir: "ltr", reviewedTemplates: false },
  { code: "hi", english: "Hindi", native: "हिन्दी", dir: "ltr", reviewedTemplates: false },
  { code: "ur", english: "Urdu", native: "اردو", dir: "rtl", reviewedTemplates: false },
  { code: "pa", english: "Punjabi (Gurmukhi)", native: "ਪੰਜਾਬੀ", dir: "ltr", reviewedTemplates: false },
  { code: "ar", english: "Arabic", native: "العربية", dir: "rtl", reviewedTemplates: false },
  { code: "ko", english: "Korean", native: "한국어", dir: "ltr", reviewedTemplates: false },
  { code: "fr", english: "French", native: "Français", dir: "ltr", reviewedTemplates: false },
];
export const LANG_CODES = LANGS.map((l) => l.code) as [LangCode, ...LangCode[]];
export const langOf = (c: string | null | undefined): Lang => LANGS.find((l) => l.code === c) ?? LANGS[0]!;
export const isLang = (c: unknown): c is LangCode => typeof c === "string" && LANGS.some((l) => l.code === c);

/**
 * Speech support per the voice provider's published language list (ElevenLabs eleven_multilingual_v2).
 * Only advertised when the provider is actually connected; Urdu, Punjabi and Cantonese are not on that list.
 */
const PROVIDER_SPEECH: Record<LangCode, boolean> = { en: true, es: true, "zh-CN": true, yue: false, vi: true, hi: true, ur: false, pa: false, ar: true, ko: true, fr: true };
export const speechAvailable = (code: LangCode, providerConnected: boolean) => providerConnected && PROVIDER_SPEECH[code];

export type Detection = { code: LangCode; confidence: number; reason: string };
const ES = /\b(hola|gracias|quiero|tengo|carro|coche|prueba|manejo|cuánto|cuanto|puedo|usted|mañana|hablar|vendedor|precio|está|disponible|camioneta|me interesa)\b/i;
const FR = /\b(bonjour|merci|voiture|je|vous|est-ce|disponible|essai|combien|prix|s'il|oui|voudrais|j'aimerais)\b/i;
const EN = /\b(the|is|are|what|how|much|price|car|truck|available|want|test|drive|hello|hi|thanks|can|i'm|my)\b/i;
const VI = /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;
const URDU_ONLY = /[ٹڈڑںےۓھگپچژک]/; // letters used in Urdu but not standard Arabic
const CANTONESE = /[嘅咗唔係冇佢啲喺嗰乜嚟睇咩點樣幾錢]/;
const TRADITIONAL = /[車價錢試駕這個們嗎買賣說話]/;

/** Detects from the customer's own words. Script-based detection is high confidence; word-based is medium; short Latin text is low. */
export function detectLanguage(msg: string): Detection {
  const m = msg.trim();
  if (/[\u0A00-\u0A7F]/.test(m)) return { code: "pa", confidence: 0.95, reason: "Gurmukhi script" };
  if (/[\u0900-\u097F]/.test(m)) return { code: "hi", confidence: 0.9, reason: "Devanagari script" };
  if (/[\uAC00-\uD7AF\u1100-\u11FF]/.test(m)) return { code: "ko", confidence: 0.95, reason: "Hangul script" };
  if (/[\u0600-\u06FF]/.test(m)) return URDU_ONLY.test(m) ? { code: "ur", confidence: 0.85, reason: "Urdu letters" } : { code: "ar", confidence: 0.75, reason: "Arabic script" };
  if (/[\u4E00-\u9FFF]/.test(m)) {
    if (CANTONESE.test(m)) return { code: "yue", confidence: 0.85, reason: "Cantonese words" };
    if (TRADITIONAL.test(m)) return { code: "yue", confidence: 0.55, reason: "Traditional characters (could be Mandarin)" };
    return { code: "zh-CN", confidence: 0.8, reason: "Chinese characters" };
  }
  if (VI.test(m)) return { code: "vi", confidence: 0.85, reason: "Vietnamese tone marks" };
  if (ES.test(m) || /[ñ¿¡]/.test(m)) return { code: "es", confidence: 0.75, reason: "Spanish words" };
  if (FR.test(m) || /[çœ]/.test(m)) return { code: "fr", confidence: 0.7, reason: "French words" };
  const words = m.split(/\s+/).length;
  if (EN.test(m) && words >= 3) return { code: "en", confidence: 0.75, reason: "English words" };
  return { code: "en", confidence: 0.3, reason: "Too short to tell" };
}

export const SWITCH_CONFIDENCE = 0.7;
/** A detected language only replaces the current one when confident and enabled; a customer's manual choice always wins. */
export function chooseLanguage(current: LangCode, source: "auto" | "customer" | "default", msg: string, enabled: LangCode[], autoDetect: boolean): { code: LangCode; switched: boolean; detection: Detection } {
  const detection = detectLanguage(msg);
  if (source === "customer" || !autoDetect) return { code: current, switched: false, detection };
  if (detection.confidence >= SWITCH_CONFIDENCE && enabled.includes(detection.code) && detection.code !== current) return { code: detection.code, switched: true, detection };
  return { code: current, switched: false, detection };
}

/** Terms that must appear unchanged in any translation: digits, VIN, stock numbers and protected names. */
export function protectedTokens(base: string, names: string[]): string[] {
  const nums = base.match(/\d[\d,.]*\d|\d/g) ?? [];
  const codes = base.match(/\b[A-HJ-NPR-Z0-9]{17}\b/g) ?? [];
  return [...new Set([...nums, ...codes, ...names.filter((n) => n && base.includes(n))])];
}
/** Accepts an AI translation only if every protected token survives and no new numbers appear. */
export function safeTranslate(base: string, candidate: string | null | undefined, names: string[]): string | null {
  if (!candidate?.trim()) return null;
  const c = candidate.trim();
  for (const t of protectedTokens(base, names)) if (!c.includes(t)) return null;
  const allowed = new Set(base.match(/\d+/g) ?? []);
  for (const n of c.match(/\d+/g) ?? []) if (!allowed.has(n)) return null;
  return c;
}

export const TRANSLATION_NOTICE = "AI translation may be imperfect. Prices, credit, legal and contract terms are confirmed in writing by our staff, who can also help in person.";
