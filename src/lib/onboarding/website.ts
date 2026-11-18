import { parseHTML } from "linkedom";
import ipaddr from "ipaddr.js";

export type DealerSuggestion = Partial<Record<"name" | "address" | "city" | "state" | "postal" | "phone" | "website" | "logo", string | undefined>> & { evidence: string; local: boolean };
export function publicAddress(address: string): boolean {
  try { return ipaddr.process(address).range() === "unicast"; } catch { return false; }
}
export function websiteUrl(input: string): URL {
  const value = input.trim();
  if (!value || value.length > 2000 || /[\s\\\u0000-\u001f]/.test(value)) throw new Error("Enter a public dealership website, such as example.com.");
  const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`);
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.port || url.search || url.hash || host.endsWith(".") || host === "localhost" || /\.(localhost|local|internal|test|invalid)$/.test(host) || (ipaddr.isValid(host) ? !publicAddress(host) : !host.includes("."))) throw new Error("Only public HTTP or HTTPS websites without credentials, query strings or custom ports are supported.");
  return url;
}
const clean = (v: unknown, max = 160) => typeof v === "string" ? v.replace(/<[^>]*>|[\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().slice(0, max) || undefined : undefined;
function publicLink(value: unknown, base: string): string | undefined {
  const raw = typeof value === "string" ? value : value && typeof value === "object" ? (value as Record<string, unknown>)["url"] : undefined;
  if (typeof raw !== "string") return undefined;
  try { return websiteUrl(new URL(raw, base).href).href; } catch { return undefined; }
}
export function extractDealers(html: string, source: string): DealerSuggestion[] {
  const { document } = parseHTML(html);
  const suggestions: DealerSuggestion[] = [];
  let count = 0;
  function visit(node: unknown, depth = 0) {
    if (depth > 12 || ++count > 2000 || !node || typeof node !== "object") return;
    if (Array.isArray(node)) { node.forEach(n => visit(n, depth + 1)); return; }
    const n = node as Record<string, unknown>;
    const types = Array.isArray(n["@type"]) ? n["@type"] : [n["@type"]];
    if (types.some(t => typeof t === "string" && /^(AutoDealer|LocalBusiness|AutomotiveBusiness|Organization)$/.test(t))) {
      const a = n["address"] && typeof n["address"] === "object" ? n["address"] as Record<string, unknown> : {};
      const state = clean(a["addressRegion"], 2);
      suggestions.push({ name: clean(n["name"], 120), address: clean(a["streetAddress"]), city: clean(a["addressLocality"], 80), state: state && /^[A-Za-z]{2}$/.test(String(a["addressRegion"])) ? state.toUpperCase() : undefined, postal: clean(a["postalCode"], 10), phone: clean(n["telephone"], 30)?.replace(/[^0-9+() .-]/g, ""), website: publicLink(n["url"], source), logo: publicLink(n["logo"], source), local: !types.includes("Organization"), evidence: "Structured website listing — review before saving" });
    }
    for (const child of Object.values(n)) if (typeof child === "object") visit(child, depth + 1);
  }
  for (const script of Array.from(document.querySelectorAll('script[type="application/ld+json"]'))) {
    try { visit(JSON.parse(script.textContent ?? "")); } catch { /* malformed listings are not facts */ }
  }
  // Microdata/contact markup is used only when no structured dealer listing exists.
  if (!suggestions.some(s => s.local)) {
    for (const el of Array.from(document.querySelectorAll('[itemtype$="/AutoDealer"], [itemtype$="/LocalBusiness"]'))) {
      const text = (p: string) => clean(el.querySelector(`[itemprop="${p}"]`)?.textContent);
      suggestions.push({ name: text("name"), address: text("streetAddress"), city: text("addressLocality"), state: text("addressRegion")?.match(/^[A-Za-z]{2}$/)?.[0]?.toUpperCase(), postal: text("postalCode"), phone: text("telephone"), website: publicLink(el.querySelector('[itemprop="url"]')?.getAttribute("href"), source), local: true, evidence: "Website contact markup — review before saving" });
    }
  }
  if (!suggestions.length) {
    const meta = (key: string) => clean(document.querySelector(`meta[property="${key}"]`)?.getAttribute("content"));
    suggestions.push({ name: meta("og:site_name"), website: source, logo: publicLink(document.querySelector('link[rel="icon"]')?.getAttribute("href"), source), local: false, evidence: "Website metadata only — local store identity is uncertain" });
  }
  const unique = new Map<string, DealerSuggestion>();
  for (const s of suggestions) if (s.name || s.address || s.website) {
    const key = JSON.stringify([s.name, s.address, s.city, s.website]);
    if (!unique.has(key)) unique.set(key, s);
  }
  return [...unique.values()].slice(0, 20);
}
export function emptyOnly(current: Record<string, string>, suggestion: DealerSuggestion): Record<string, string> {
  const result = { ...current };
  for (const key of ["name", "address", "city", "state", "postal", "phone", "website"] as const) {
    if (!result[key]?.trim() && suggestion[key]) result[key] = suggestion[key];
  }
  return result;
}