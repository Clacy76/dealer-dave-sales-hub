// App appearance + UI language preferences (separate from Dave's customer-chat language).
// Applied before first paint by BOOTSTRAP (root <head>), persisted per device in localStorage and per user in profiles.ui_prefs.
export const PALETTES = [
  { id: "dealeriq", label: "DealerIQ Navy & Electric Blue", swatch: ["#13203a", "#1f7ae0"] },
  { id: "graphite", label: "Graphite & Teal", swatch: ["#1d2329", "#14a3a3"] },
  { id: "racing", label: "Black & Racing Red", swatch: ["#141414", "#d32f2f"] },
  { id: "forest", label: "Forest Green & Gold", swatch: ["#143525", "#e0a93b"] },
  { id: "sunset", label: "Charcoal & Orange", swatch: ["#22201f", "#e8772e"] },
  { id: "royal", label: "Royal Blue & Yellow", swatch: ["#0d2a78", "#f5b400"] },
  { id: "plum", label: "Plum & Silver", swatch: ["#2c1838", "#8e5cc4"] },
] as const;
export type PaletteId = (typeof PALETTES)[number]["id"];
export type ThemeMode = "light" | "dark" | "system";
export const isPalette = (v: unknown): v is PaletteId => PALETTES.some((p) => p.id === v);

export const LANGS = [
  { id: "en", label: "English", dir: "ltr" }, { id: "es", label: "Español", dir: "ltr" }, { id: "fr", label: "Français", dir: "ltr" },
  { id: "vi", label: "Tiếng Việt", dir: "ltr" }, { id: "zh-CN", label: "中文（简体）", dir: "ltr" }, { id: "ko", label: "한국어", dir: "ltr" },
  { id: "ar", label: "العربية", dir: "rtl" }, { id: "ur", label: "اردو", dir: "rtl" },
] as const;
export type LangId = (typeof LANGS)[number]["id"];
export const isLang = (v: unknown): v is LangId => LANGS.some((l) => l.id === v);
export const dirOf = (l: LangId) => LANGS.find((x) => x.id === l)?.dir ?? "ltr";

export type UiPrefs = { theme?: ThemeMode; palette?: PaletteId; lang?: LangId };
const KEY = "diq-ui-prefs";

export function readLocal(): UiPrefs {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? "{}") as UiPrefs; return sanitize(v); } catch { return {}; }
}
export function sanitize(v: unknown): UiPrefs {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const out: UiPrefs = {};
  if (o["theme"] === "light" || o["theme"] === "dark" || o["theme"] === "system") out.theme = o["theme"];
  if (isPalette(o["palette"])) out.palette = o["palette"];
  if (isLang(o["lang"])) out.lang = o["lang"];
  return out;
}
export function writeLocal(p: UiPrefs) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* this visit only */ } }

/** Resolves the palette: the user's own choice wins; otherwise the dealership's brand default; otherwise DealerIQ. */
export const resolvePalette = (user: PaletteId | undefined, dealership: string | null | undefined): PaletteId => user ?? (isPalette(dealership) ? dealership : "dealeriq");
export const resolveDark = (mode: ThemeMode | undefined, systemDark: boolean) => (mode === "dark" ? true : mode === "light" ? false : systemDark);

export function applyToDocument(p: UiPrefs, dealershipPalette?: string | null) {
  const el = document.documentElement;
  const dark = resolveDark(p.theme, window.matchMedia("(prefers-color-scheme: dark)").matches);
  el.setAttribute("data-theme", dark ? "dark" : "light");
  el.setAttribute("data-palette", resolvePalette(p.palette, dealershipPalette ?? el.getAttribute("data-dealer-palette")));
  const lang = p.lang ?? "en";
  el.lang = lang; el.dir = dirOf(lang);
}

/** Inline, dependency-free copy of applyToDocument for the root <head> so the first paint is already correct. */
export const BOOTSTRAP = `try{var p=JSON.parse(localStorage.getItem("${KEY}")||"{}");var e=document.documentElement;var m=p.theme;var d=m==="dark"||(m!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);e.setAttribute("data-theme",d?"dark":"light");var dp=localStorage.getItem("diq-dealer-palette");e.setAttribute("data-palette",p.palette||dp||"dealeriq");if(p.lang){e.lang=p.lang;e.dir=(p.lang==="ar"||p.lang==="ur")?"rtl":"ltr";}}catch(x){}`;
