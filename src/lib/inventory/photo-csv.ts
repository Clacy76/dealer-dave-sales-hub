import { autoMap, parseCSV, validateRows } from "./csv";
import { approvedFeedUrl, safeFeedUrl } from "../feeds/security";

export const HILINE_PHOTO_DEALERSHIP = "18e41ad9-fe06-407b-9533-d02c7c1830b9";
// Owner-reported written DealerSync confirmation; source scope is not a retrieval/release gate.
export const DEALERSYNC_PHOTO_RIGHTS = { confirmedOn: "2026-11-13", contact: "Alex Garcia", download: true, store: true, display: true, providerRateLimit: null, validity: "Until dealer deletion or vehicle sale/removal" } as const;
export const PHOTO_SOURCE_APPROVALS: Readonly<Record<string, { hosts: readonly string[]; rightsReference: string }>> = {
  [HILINE_PHOTO_DEALERSHIP]: { hosts: ["images.dealersync.com"], rightsReference: "DealerSync Alex Garcia written confirmation 2026-11-13, reported by Curtis Lacy" },
};
type Identity = { id: string; dealership_id: string; vin: string | null; stock_number: string | null };

const labels = { single: "Single URL", pipe: "Pipe |", semicolon: "Semicolon ;", comma: "Comma ,", newline: "Newlines", json: "JSON array", other: "Other / malformed" };
type Syntax = keyof typeof labels;
const urlBoundary = /([|;,\r\n]+)\s*(?=(?:https?:\/\/|\/\/))/gi;

/** Split only delimiters immediately preceding another URL; commas in paths/queries stay intact. */
export function diagnosePhotoCell(raw: string) {
  const value = raw.trim();
  const formats = new Set<Syntax>();
  let tokens: string[] = [];
  if (!value) return { tokens, formats: [] as Syntax[], structure: "Empty" };
  if (value.startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(value);
      if (!Array.isArray(parsed) || !parsed.every(v => typeof v === "string")) throw new Error();
      tokens = parsed.map(v => v.trim()).filter(Boolean); formats.add("json");
    } catch { tokens = [value]; formats.add("other"); }
  } else {
    for (const match of value.matchAll(urlBoundary)) {
      const boundary = match[1] ?? "";
      if (boundary.includes("|")) formats.add("pipe");
      if (boundary.includes(";")) formats.add("semicolon");
      if (boundary.includes(",")) formats.add("comma");
      if (/[\r\n]/.test(boundary)) formats.add("newline");
    }
    tokens = value.split(/(?:[|;,\r\n]+)\s*(?=(?:https?:\/\/|\/\/))/i).map(v => v.trim()).filter(Boolean);
    if (!formats.size) formats.add(/^(https?:\/\/|\/\/)[^\s]+$/i.test(value) ? "single" : "other");
  }
  // Static placeholders only: never return any source host, path, query, credential or VIN in examples.
  const shapes = tokens.slice(0, 3).map(v => /^https:\/\//i.test(v) ? "https://[host]/[redacted]" : /^http:\/\//i.test(v) ? "http://[host]/[redacted]" : v.startsWith("//") ? "//[host]/[redacted]" : "[unrecognized value]");
  const structure = formats.has("json") ? `[${shapes.map(v => JSON.stringify(v)).join(", ")}]` : shapes.join(" [delimiter] ");
  return { tokens, formats: [...formats], structure };
}

function rejectionReason(value: string): string | null {
  if (value.length > 2048) return "Too long (>2,048 characters)";
  if (diagnosePhotoCell(value).tokens.length > 1 || value.startsWith("[")) return "Unsplit list / unsupported format";
  if (/\s/.test(value)) return "Malformed URL / whitespace";
  if (value.startsWith("//")) return "Protocol-relative (HTTPS not explicit)";
  let url: URL;
  try { url = new URL(value); } catch { return "Malformed URL / unsupported format"; }
  if (url.protocol === "http:") return "HTTP (not upgraded)";
  if (url.protocol !== "https:") return "Unsupported scheme";
  if (url.username || url.password) return "Embedded credentials";
  if (url.port && url.port !== "443") return "Disallowed port";
  if (url.hash) return "URL fragment";
  if (!safeFeedUrl(value)) return "Private / local / IP / invalid host";
  return null;
}

export function photoCsvHeaders(text: string) {
  if (new TextEncoder().encode(text).byteLength > 10 * 1024 * 1024) throw new Error("CSV exceeds 10 MB.");
  return parseCSV(text)[0] ?? [];
}

/** Metadata-only review. Never fetch URLs, display remote images, or authorize writes. */
export function reviewPhotoCsv(text: string, selected: string[], separator: string, existing: Identity[], dealershipId: string, rightsConfirmed: boolean) {
  if (dealershipId !== HILINE_PHOTO_DEALERSHIP) throw new Error("This DealerSync photo review is HiLine-only.");
  const headers = photoCsvHeaders(text);
  if (new Set(headers).size !== headers.length) throw new Error("Duplicate CSV headers must be resolved.");
  const body = parseCSV(text).slice(1);
  if (!body.length || body.length > 5000) throw new Error("Choose a complete CSV with 1–5,000 rows.");
  const dealer = headers.findIndex(h => /^dealer[\s_-]*id$/i.test(h.trim()));
  if (dealer < 0 || body.some(row => row[dealer]?.trim() !== "HiLineMotors")) throw new Error("Every row must have exact DealerID HiLineMotors.");
  if (!selected.length || selected.some(h => !headers.includes(h))) throw new Error("Select the actual photo URL column(s).");
  if (!["auto", "single", "|", ";", ",", "newline", "json"].includes(separator)) throw new Error("Select a supported photo separator.");
  const mapped = autoMap(headers);
  const validated = validateRows(body, { ...(mapped.vin !== undefined ? { vin: mapped.vin } : {}), ...(mapped.stock_number !== undefined ? { stock_number: mapped.stock_number } : {}) });
  if (validated.errors.length || validated.duplicates.length) throw new Error("VIN/stock rows must be valid and unique.");
  let matched = 0, unmatched = 0, conflicts = 0, rowsWithUrls = 0, urls = 0, rejected = 0, approved = 0;
  const hosts = new Set<string>();
  const formats: Record<string, number> = {};
  const schemes = { http: 0, https: 0, protocolRelative: 0, other: 0 };
  const reasons: Record<string, number> = {};
  const httpsReasons: Record<string, number> = {};
  const structures = new Set<string>();
  const normalize = (v: string | null | undefined) => (v ?? "").trim().toUpperCase();
  const scoped = existing.filter(v => v.dealership_id === dealershipId);
  const approval = PHOTO_SOURCE_APPROVALS[dealershipId];
  for (const row of validated.valid) {
    const vin = normalize(String(row.data.vin ?? "")), stock = normalize(String(row.data.stock_number ?? ""));
    const a = vin ? scoped.filter(v => normalize(v.vin) === vin) : [];
    const b = stock ? scoped.filter(v => normalize(v.stock_number) === stock) : [];
    if (a.length > 1 || b.length > 1 || (a[0] && b[0] && a[0].id !== b[0].id) || (!a[0] && b[0]?.vin && vin && normalize(b[0].vin) !== vin)) { conflicts++; continue; }
    if (!(a[0] ?? b[0])) { unmatched++; continue; }
    matched++;
    const cells = body[row.row_number - 2] ?? [];
    const entries = [...new Set(selected.flatMap(h => {
      const value = (cells[headers.indexOf(h)] ?? "").trim();
      if (!value) return [];
      const diagnostic = diagnosePhotoCell(value);
      for (const f of diagnostic.formats) formats[labels[f]] = (formats[labels[f]] ?? 0) + 1;
      if (structures.size < 3) structures.add(diagnostic.structure);
      for (const token of diagnostic.tokens) {
        if (/^https:\/\//i.test(token)) schemes.https++;
        else if (/^http:\/\//i.test(token)) schemes.http++;
        else if (token.startsWith("//")) schemes.protocolRelative++;
        else schemes.other++;
      }
      if (separator === "auto") return diagnostic.tokens;
      if (separator === "json") return diagnostic.formats.includes("json") ? diagnostic.tokens : [value];
      return separator === "single" ? [value] : value.split(separator === "newline" ? /\r?\n/ : separator).map(s => s.trim());
    }).filter(Boolean))];
    if (entries.length) rowsWithUrls++;
    for (const value of entries) {
      const reason = rejectionReason(value);
      const url = reason ? null : safeFeedUrl(value);
      if (reason || !url) {
        const label = reason ?? "Malformed URL / unsupported format";
        rejected++; reasons[label] = (reasons[label] ?? 0) + 1;
        if (/^https:\/\//i.test(value)) httpsReasons[label] = (httpsReasons[label] ?? 0) + 1;
        continue;
      }
      urls++; hosts.add(url.hostname);
      if (rightsConfirmed && approval?.rightsReference && approvedFeedUrl(value, approval.hosts)) approved++;
    }
  }
  const lists = Object.keys(formats).filter(f => f !== labels.single && f !== labels.other);
  const recommendation = schemes.http > 0 && !schemes.https && !schemes.protocolRelative && !schemes.other
    ? "All detected URLs are HTTP. Ask DealerSync for explicit HTTPS photo URLs and verified source-host copying/display rights; HTTP is never upgraded automatically."
    : lists.length && separator !== "auto"
      ? `Detected ${lists.join(" / ")}. Select Auto-detect and review again; list delimiters are not photo absence.`
      : schemes.protocolRelative > 0
        ? "Protocol-relative URLs need provider-confirmed explicit HTTPS URLs; no scheme is added automatically."
        : schemes.other > 0
          ? "Some cells have unsupported syntax. Ask DealerSync for the Photo Url List format/delimiter and explicit HTTPS URLs; do not share raw URLs."
          : urls > 0
            ? "HTTPS candidates were found. DealerSync rights are confirmed for images.dealersync.com; protected retrieval, durable storage and tested activation remain required. No photos were imported."
            : "No accepted HTTPS candidates yet. Review scheme and rejection counts; this does not establish that photos are missing.";
  return { totalRows: body.length, matched, unmatched, conflicts, rowsWithUrls, urls, rejected, approved, hosts: [...hosts].sort(), columns: selected, schemes, formats, reasons, httpsReasons, structures: [...structures], recommendation, imported: 0, downloadEnabled: false as const };
}