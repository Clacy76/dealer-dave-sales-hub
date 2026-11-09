// Pure helpers for the Customer Opportunity Map. Areas are ZIP or city centroids only — never street addresses or device location.
export type AreaFields = { city: string | null; region: string | null; postal_code: string | null; country: string | null };
export type Grouping = "zip" | "city";

const clean = (s: string | null | undefined) => (s ?? "").trim().toLowerCase().replace(/\s+/g, " ");

/** Cache key for a ZIP centroid; US ZIP+4 collapses to 5 digits. */
export function zipKey(a: AreaFields): string | null {
  const country = (a.country || "US").toUpperCase();
  const raw = (a.postal_code ?? "").trim().toUpperCase();
  if (!raw) return null;
  const z = country === "US" ? /^\d{5}/.exec(raw)?.[0] : raw.replace(/\s+/g, " ");
  return z ? `zip:${country}:${z}` : null;
}
export function cityKey(a: AreaFields): string | null {
  const city = clean(a.city);
  if (!city) return null;
  return `city:${(a.country || "US").toUpperCase()}:${city}|${clean(a.region)}`;
}
/** Key used to place a lead: ZIP when given, otherwise city. Null = unmapped (never guessed). */
export const placeKey = (a: AreaFields, g: Grouping): string | null => (g === "city" ? cityKey(a) ?? zipKey(a) : zipKey(a) ?? cityKey(a));

export type Point = { lat: number; lng: number; label: string };
export type Group<T> = { key: string; label: string; lat: number; lng: number; items: T[] };

/** Groups leads by area; leads without a resolvable centroid are returned as unmapped. */
export function groupLeads<T extends AreaFields>(leads: T[], centroids: Record<string, Point | null>, g: Grouping): { groups: Group<T>[]; unmapped: T[] } {
  const groups = new Map<string, Group<T>>(); const unmapped: T[] = [];
  for (const l of leads) {
    const keys = g === "city" ? [cityKey(l), zipKey(l)] : [zipKey(l), cityKey(l)];
    const k = keys.find((x) => x && centroids[x]);
    if (!k) { unmapped.push(l); continue; }
    const p = centroids[k]!;
    // At city level, ZIP-only leads group under the ZIP's resolved city label.
    const gk = g === "city" ? `label:${p.label.split(",")[0]!.trim().toLowerCase()}` : k;
    const label = g === "city" ? p.label.split(",")[0]!.trim() : p.label;
    const cur = groups.get(gk) ?? { key: gk, label, lat: 0, lng: 0, items: [] };
    cur.items.push(l);
    cur.lat += (p.lat - cur.lat) / cur.items.length; cur.lng += (p.lng - cur.lng) / cur.items.length;
    groups.set(gk, cur);
  }
  return { groups: [...groups.values()].sort((a, b) => b.items.length - a.items.length), unmapped };
}

export function areaKeysFor(leads: AreaFields[]): string[] {
  const s = new Set<string>();
  for (const l of leads) { const z = zipKey(l); const c = cityKey(l); if (z) s.add(z); if (c) s.add(c); }
  return [...s];
}
