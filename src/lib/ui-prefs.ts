import { isHex, paletteVars } from "./palette-color";
import { normalizeLayout, type DashLayout } from "./dashboard-layout";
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
  { id: "nfl-arizona", label: "Arizona Cardinal & Black", swatch: ["#97233F", "#000000"], group: "Football team colors" },
  { id: "nfl-atlanta", label: "Atlanta Red & Black", swatch: ["#A71930", "#000000"], group: "Football team colors" },
  { id: "nfl-baltimore", label: "Baltimore Purple & Gold", swatch: ["#241773", "#9E7C0C"], group: "Football team colors" },
  { id: "nfl-buffalo", label: "Buffalo Royal & Red", swatch: ["#00338D", "#C60C30"], group: "Football team colors" },
  { id: "nfl-carolina", label: "Carolina Blue & Black", swatch: ["#0085CA", "#101820"], group: "Football team colors" },
  { id: "nfl-chicago", label: "Chicago Navy & Orange", swatch: ["#0B162A", "#C83803"], group: "Football team colors" },
  { id: "nfl-cincinnati", label: "Cincinnati Orange & Black", swatch: ["#FB4F14", "#000000"], group: "Football team colors" },
  { id: "nfl-cleveland", label: "Cleveland Brown & Orange", swatch: ["#311D00", "#FF3C00"], group: "Football team colors" },
  { id: "nfl-dallas", label: "Dallas Navy & Silver", swatch: ["#003594", "#869397"], group: "Football team colors" },
  { id: "nfl-denver", label: "Denver Orange & Navy", swatch: ["#FB4F14", "#002244"], group: "Football team colors" },
  { id: "nfl-detroit", label: "Detroit Honolulu Blue & Silver", swatch: ["#0076B6", "#B0B7BC"], group: "Football team colors" },
  { id: "nfl-greenbay", label: "Green Bay Green & Gold", swatch: ["#203731", "#FFB612"], group: "Football team colors" },
  { id: "nfl-houston", label: "Houston Navy & Red", swatch: ["#03202F", "#A71930"], group: "Football team colors" },
  { id: "nfl-indianapolis", label: "Indianapolis Blue & White", swatch: ["#002C5F", "#A2AAAD"], group: "Football team colors" },
  { id: "nfl-jacksonville", label: "Jacksonville Teal & Gold", swatch: ["#006778", "#D7A22A"], group: "Football team colors" },
  { id: "nfl-kansascity", label: "Kansas City Red & Gold", swatch: ["#E31837", "#FFB81C"], group: "Football team colors" },
  { id: "nfl-lasvegas", label: "Las Vegas Silver & Black", swatch: ["#000000", "#A5ACAF"], group: "Football team colors" },
  { id: "nfl-lachargers", label: "Los Angeles Powder Blue & Gold", swatch: ["#0080C6", "#FFC20E"], group: "Football team colors" },
  { id: "nfl-larams", label: "Los Angeles Royal & Sol", swatch: ["#003594", "#FFA300"], group: "Football team colors" },
  { id: "nfl-miami", label: "Miami Aqua & Orange", swatch: ["#008E97", "#FC4C02"], group: "Football team colors" },
  { id: "nfl-minnesota", label: "Minnesota Purple & Gold", swatch: ["#4F2683", "#FFC62F"], group: "Football team colors" },
  { id: "nfl-newengland", label: "New England Navy & Red", swatch: ["#002244", "#C60C30"], group: "Football team colors" },
  { id: "nfl-neworleans", label: "New Orleans Black & Gold", swatch: ["#101820", "#D3BC8D"], group: "Football team colors" },
  { id: "nfl-nygiants", label: "New York Blue & Red", swatch: ["#0B2265", "#A71930"], group: "Football team colors" },
  { id: "nfl-nyjets", label: "New York Green & White", swatch: ["#125740", "#A0A0A0"], group: "Football team colors" },
  { id: "nfl-philadelphia", label: "Philadelphia Midnight Green & Silver", swatch: ["#004C54", "#A5ACAF"], group: "Football team colors" },
  { id: "nfl-pittsburgh", label: "Pittsburgh Black & Gold", swatch: ["#101820", "#FFB612"], group: "Football team colors" },
  { id: "nfl-sanfrancisco", label: "San Francisco Red & Gold", swatch: ["#AA0000", "#B3995D"], group: "Football team colors" },
  { id: "nfl-seattle", label: "Seattle Navy & Action Green", swatch: ["#002244", "#69BE28"], group: "Football team colors" },
  { id: "nfl-tampabay", label: "Tampa Bay Red & Pewter", swatch: ["#D50A0A", "#34302B"], group: "Football team colors" },
  { id: "nfl-tennessee", label: "Tennessee Navy & Titans Blue", swatch: ["#0C2340", "#4B92DB"], group: "Football team colors" },
  { id: "nfl-washington", label: "Washington Burgundy & Gold", swatch: ["#5A1414", "#FFB612"], group: "Football team colors" },
] as const;
/** Built-in palettes styled by CSS rules; the rest derive their tokens from swatches. */
const CSS_PALETTES = new Set(["dealeriq", "graphite", "racing", "forest", "sunset", "royal", "plum"]);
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

export type DashboardTheme = "modern" | "tower";
export type CustomColors = { main: string; second: string };
export type UiPrefs = { theme?: ThemeMode; palette?: PaletteId | "custom"; custom?: CustomColors; lang?: LangId; dashboardTheme?: DashboardTheme; dashboardLayouts?: Record<string, DashLayout>; /** Sales League look, per dealership id. Presentation only. */ leagueSport?: Record<string, "football" | "baseball">; /** When each look was chosen (ms), so the newest choice wins across devices. */ leagueSportAt?: Record<string, number> };
const KEY = "diq-ui-prefs";

export function readLocal(): UiPrefs {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? "{}") as UiPrefs; return sanitize(v); } catch { return {}; }
}
export function sanitize(v: unknown): UiPrefs {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const out: UiPrefs = {};
  if (o["theme"] === "light" || o["theme"] === "dark" || o["theme"] === "system") out.theme = o["theme"];
  const c = o["custom"] as Record<string, unknown> | undefined;
  if (c && isHex(c["main"]) && isHex(c["second"])) out.custom = { main: c["main"], second: c["second"] };
  if (isPalette(o["palette"]) || (o["palette"] === "custom" && out.custom)) out.palette = o["palette"] as PaletteId | "custom";
  if (isLang(o["lang"])) out.lang = o["lang"];
  if (o["dashboardTheme"] === "modern" || o["dashboardTheme"] === "tower") out.dashboardTheme = o["dashboardTheme"];
  const layouts = o["dashboardLayouts"];
  if (layouts && typeof layouts === "object" && !Array.isArray(layouts)) {
    out.dashboardLayouts = Object.fromEntries(Object.entries(layouts).filter(([scope, value]) => (scope === "c" || scope === "d") && value && typeof value === "object").map(([scope, value]) => [scope, normalizeLayout(value)]));
  }
  const sport = o["leagueSport"];
  if (sport && typeof sport === "object" && !Array.isArray(sport)) {
    const kept = Object.entries(sport).filter(([id, v]) => /^[0-9a-f-]{36}$/i.test(id) && (v === "football" || v === "baseball")).slice(0, 50) as [string, "football" | "baseball"][];
    if (kept.length) out.leagueSport = Object.fromEntries(kept);
    const at = o["leagueSportAt"];
    const times = at && typeof at === "object" && !Array.isArray(at) ? Object.entries(at).filter(([id, v]) => kept.some(([k]) => k === id) && typeof v === "number" && Number.isFinite(v) && v > 0) as [string, number][] : [];
    if (times.length) out.leagueSportAt = Object.fromEntries(times);
  }
  return out;
}
export function writeLocal(p: UiPrefs) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* this visit only */ } }

/** Resolves the palette: the user's own choice wins; otherwise the dealership's brand default; otherwise DealerIQ. */
export const resolvePalette = (user: PaletteId | "custom" | undefined, dealership: string | null | undefined): PaletteId | "custom" => user ?? (isPalette(dealership) ? dealership : "dealeriq");
/** Inline token overrides for swatch-derived and custom palettes; empty for CSS-rule palettes. */
export function paletteOverrides(id: PaletteId | "custom", custom?: CustomColors): Record<string, string> {
  if (id === "custom") return custom ? paletteVars(custom.main, custom.second) : {};
  if (CSS_PALETTES.has(id)) return {};
  const p = PALETTES.find((x) => x.id === id);
  return p ? paletteVars(p.swatch[0], p.swatch[1]) : {};
}
const VARS_KEY = "diq-palette-vars";
const TOKENS = ["--brand-h", "--brand-c", "--side-h", "--side-c", "--acc-h", "--acc-c"];
export const resolveDark = (mode: ThemeMode | undefined, systemDark: boolean) => (mode === "dark" ? true : mode === "light" ? false : systemDark);

export function applyToDocument(p: UiPrefs, dealershipPalette?: string | null) {
  const el = document.documentElement;
  const dark = resolveDark(p.theme, window.matchMedia("(prefers-color-scheme: dark)").matches);
  el.setAttribute("data-theme", dark ? "dark" : "light");
  const id = resolvePalette(p.palette, dealershipPalette ?? el.getAttribute("data-dealer-palette"));
  el.setAttribute("data-palette", id);
  const vars = paletteOverrides(id, p.custom);
  for (const t of TOKENS) el.style.removeProperty(t);
  for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v);
  try { localStorage.setItem(VARS_KEY, JSON.stringify(vars)); } catch { /* ignore */ }
  const lang = p.lang ?? "en";
  el.lang = lang; el.dir = dirOf(lang);
}

/** Inline, dependency-free copy of applyToDocument for the root <head> so the first paint is already correct. */
export const BOOTSTRAP = `try{var p=JSON.parse(localStorage.getItem("${KEY}")||"{}");var e=document.documentElement;var m=p.theme;var d=m==="dark"||(m!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);e.setAttribute("data-theme",d?"dark":"light");var dp=localStorage.getItem("diq-dealer-palette");e.setAttribute("data-palette",p.palette||dp||"dealeriq");var pv=JSON.parse(localStorage.getItem("${VARS_KEY}")||"{}");for(var k in pv){if(/^--(brand|side|acc)-[hc]$/.test(k))e.style.setProperty(k,String(pv[k]).replace(/[^0-9.]/g,""));}if(p.lang){e.lang=p.lang;e.dir=(p.lang==="ar"||p.lang==="ur")?"rtl":"ltr";}}catch(x){}`;
