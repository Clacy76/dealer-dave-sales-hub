/** Pure helpers for website inventory scraping (client-safe). */
export type ScrapedVehicle = {
  vin?: string | null; stock_number?: string | null; year?: number | string | null; make?: string | null; model?: string | null;
  trim?: string | null; price?: number | string | null; mileage?: number | string | null; exterior_color?: string | null;
  condition?: string | null; body_style?: string | null; url?: string | null;
};

export const SCRAPE_COLUMNS = ["VIN", "Stock Number", "Year", "Make", "Model", "Trim", "Body Style", "Price", "Mileage", "Color", "Condition"] as const;

const num = (v: unknown) => { const s = String(v ?? "").replace(/[^0-9.]/g, ""); return s && Number(s) > 0 ? String(Math.round(Number(s))) : ""; };
const txt = (v: unknown) => String(v ?? "").trim();
const cond = (v: unknown) => { const s = txt(v).toLowerCase(); if (/cert|cpo/.test(s)) return "certified"; if (/new/.test(s)) return "new"; if (/used|pre-?owned/.test(s)) return "used"; return ""; };

/** Normalizes, drops rows without VIN/stock, de-duplicates by VIN then stock. Never invents values. */
export function normalizeScraped(list: ScrapedVehicle[]): string[][] {
  const seen = new Set<string>(); const out: string[][] = [];
  for (const v of list) {
    const vin = txt(v.vin).toUpperCase().replace(/[^A-Z0-9]/g, "");
    const stock = txt(v.stock_number);
    const key = vin.length === 17 ? `v:${vin}` : stock ? `s:${stock}` : "";
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push([vin.length === 17 ? vin : "", stock, num(v.year), txt(v.make), txt(v.model), txt(v.trim), txt(v.body_style), num(v.price), num(v.mileage), txt(v.exterior_color), cond(v.condition)]);
  }
  return out;
}

export function toCsv(rows: string[][]): string {
  const esc = (raw: string) => { const s = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [SCRAPE_COLUMNS.join(","), ...rows.map((r) => r.map(esc).join(","))].join("\n");
}

/** Only public https pages; no credentials, IPs or local hosts. */
export function safeDealerUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" || u.username || u.password) return null;
    if (/^(localhost|.*\.local|.*\.internal)$/i.test(u.hostname) || /^[\d.]+$/.test(u.hostname) || u.hostname.includes(":")) return null;
    if (!u.hostname.includes(".")) return null;
    return u.toString();
  } catch { return null; }
}
