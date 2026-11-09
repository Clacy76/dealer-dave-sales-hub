/** Feed parsing: CSV, JSON and XML into a header row + string rows. Pure, runs in browser and server. */
import { parseCSV, autoMap, IMPORT_FIELDS, type Mapping, type ImportField } from "@/lib/inventory/csv";

export type FeedFormat = "csv" | "json" | "xml";
export type ParsedFeed = { format: FeedFormat; headers: string[]; rows: string[][]; recordPath?: string };

export function detectFormat(text: string, contentType = ""): FeedFormat {
  const ct = contentType.toLowerCase();
  if (ct.includes("json")) return "json";
  if (ct.includes("xml")) return "xml";
  const t = text.trimStart();
  if (t.startsWith("{") || t.startsWith("[")) return "json";
  if (t.startsWith("<")) return "xml";
  return "csv";
}

const scalar = (v: unknown): string => (v === null || v === undefined ? "" : typeof v === "object" ? "" : String(v));

/** Flatten one record: nested objects become "parent.child"; arrays of scalars join with "|". */
function flatten(obj: Record<string, unknown>, prefix = "", out: Record<string, string> = {}, depth = 0): Record<string, string> {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (Array.isArray(v)) out[key] = v.map(x => (typeof x === "object" && x ? scalar((x as Record<string, unknown>)["url"] ?? (x as Record<string, unknown>)["href"]) : scalar(x))).filter(Boolean).join("|");
    else if (v && typeof v === "object" && depth < 2) flatten(v as Record<string, unknown>, key, out, depth + 1);
    else out[key] = scalar(v);
  }
  return out;
}

function tabulate(records: Record<string, string>[]): { headers: string[]; rows: string[][] } {
  const headers: string[] = [];
  for (const r of records) for (const k of Object.keys(r)) if (!headers.includes(k)) headers.push(k);
  return { headers, rows: records.map(r => headers.map(h => r[h] ?? "")) };
}

/** Find the largest array of objects in a JSON document (e.g. root, `vehicles`, `data.items`). */
function findRecords(doc: unknown, path = ""): { path: string; items: Record<string, unknown>[] } | null {
  if (Array.isArray(doc)) {
    const items = doc.filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x));
    return items.length ? { path: path || "$", items } : null;
  }
  if (doc && typeof doc === "object") {
    let best: { path: string; items: Record<string, unknown>[] } | null = null;
    for (const [k, v] of Object.entries(doc)) {
      const found = findRecords(v, path ? `${path}.${k}` : k);
      if (found && (!best || found.items.length > best.items.length)) best = found;
    }
    return best;
  }
  return null;
}

const decode = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&").trim();

/** Minimal XML record extraction: the most repeated element whose children are simple fields. */
function parseXml(text: string): { headers: string[]; rows: string[][]; recordPath: string } {
  const body = text.replace(/<\?xml[^>]*\?>/g, "").replace(/<!--[\s\S]*?-->/g, "").replace(/<!DOCTYPE[^>]*>/gi, "");
  const counts = new Map<string, number>();
  for (const m of body.matchAll(/<([A-Za-z_][\w.-]*)[\s>]/g)) counts.set(m[1]!, (counts.get(m[1]!) ?? 0) + 1);
  const candidates = [...counts.entries()].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]);
  for (const [tag] of candidates) {
    const re = new RegExp(`<${tag}(\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "g");
    const records: Record<string, string>[] = [];
    for (const m of body.matchAll(re)) {
      const inner = m[2] ?? "";
      const rec: Record<string, string> = {};
      for (const a of (m[1] ?? "").matchAll(/([\w.-]+)="([^"]*)"/g)) rec[`@${a[1]}`] = decode(a[2]!);
      for (const c of inner.matchAll(/<([A-Za-z_][\w.-]*)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g)) {
        const val = c[2] ?? "";
        if (/<[A-Za-z_]/.test(val.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, ""))) continue;
        rec[c[1]!] = rec[c[1]!] ? `${rec[c[1]!]}|${decode(val)}` : decode(val);
      }
      if (Object.keys(rec).length >= 2) records.push(rec);
    }
    if (records.length >= 1 && Object.keys(records[0]!).length >= 2) return { ...tabulate(records), recordPath: tag };
  }
  throw new Error("No repeating vehicle records found in the XML feed.");
}

export function parseFeed(text: string, format: FeedFormat | "auto" = "auto", contentType = ""): ParsedFeed {
  if (!text.trim()) throw new Error("The feed is empty.");
  const f = format === "auto" ? detectFormat(text, contentType) : format;
  if (f === "csv") {
    const all = parseCSV(text);
    if (all.length < 2) throw new Error("The CSV feed has no vehicle rows.");
    return { format: f, headers: all[0]!, rows: all.slice(1) };
  }
  if (f === "json") {
    let doc: unknown;
    try { doc = JSON.parse(text); } catch { throw new Error("The feed is not valid JSON."); }
    const found = findRecords(doc);
    if (!found) throw new Error("No list of vehicle records found in the JSON feed.");
    return { format: f, recordPath: found.path, ...tabulate(found.items.map(i => flatten(i))) };
  }
  return { format: f, ...parseXml(text) };
}

/** Match nested / provider-style headers (e.g. "vehicle.vin", "StockNumber", "InternetPrice"). */
export function autoMapFeed(headers: string[]): Mapping {
  const simplified = headers.map(h => (h.split(".").pop() ?? h).replace(/^@/, "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " "));
  return autoMap(simplified);
}

/** Saved mapping uses header names so it survives column reordering. */
export const mappingToNames = (m: Mapping, headers: string[]) => Object.fromEntries(Object.entries(m).filter(([, i]) => i !== undefined && headers[i as number] !== undefined).map(([k, i]) => [k, headers[i as number]!])) as Partial<Record<ImportField, string>>;
export function mappingFromNames(names: Record<string, string>, headers: string[]): Mapping {
  const out: Mapping = {};
  for (const [field, name] of Object.entries(names)) {
    if (!IMPORT_FIELDS.some(f=>f.key===field)) throw new Error(`Unsupported import target: ${field}`);
    const i = headers.indexOf(name);
    if (i < 0) throw new Error(`Mapped source column is missing: ${name}`);
    if (field === "status" && /^(new[\s/_-]*used|condition)$/i.test(name.trim())) throw new Error("Map New/Used to Condition, not Status; availability requires a separate source column.");
    out[field as ImportField] = i;
  }
  return out;
}
export const missingRequired = (names: Record<string, string>) => (names["vin"] || names["stock_number"] ? [] : ["VIN or stock number"]);
