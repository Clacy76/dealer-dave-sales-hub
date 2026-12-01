/**
 * Inventory CSV parsing, column mapping, and row validation.
 * Pure functions (no I/O) so they can be unit tested. The database RPC
 * `commit_inventory_import` re-checks identity, matching and permissions.
 * Header aliases follow the Academy feed parser's approach; Academy's
 * delete-missing behavior is intentionally NOT reused.
 */
import { parseSourcePhotoUrls } from "./source-photos";

export type ImportField =
  | "vin" | "stock_number" | "source_key" | "year" | "make" | "model" | "trim_level" | "body_style"
  | "exterior_color" | "interior_color" | "mileage" | "price" | "msrp" | "condition" | "status"
  | "engine" | "transmission" | "drivetrain" | "fuel_type" | "description" | "source_updated_at" | "external_vehicle_id" | "external_dealer_id" | "original_vehicle_url" | "source_photo_urls";

export const IMPORT_FIELDS: { key: ImportField; label: string; aliases: string[] }[] = [
  { key: "external_vehicle_id", label: "Existing DealerIQ vehicle ID", aliases: ["external_vehicle_id", "dealeriq vehicle id", "original vehicle id"] },
  { key: "external_dealer_id", label: "Existing DealerIQ dealer ID", aliases: ["external_dealer_id", "dealeriq dealer id", "original dealer id"] },
  { key: "original_vehicle_url", label: "Original DealerIQ URL", aliases: ["original_vehicle_url", "vehicle url", "qr url", "destination url", "original qr url"] },
  { key: "vin", label: "VIN", aliases: ["vin", "vin number", "vehicle vin", "vin #"] },
  { key: "stock_number", label: "Stock #", aliases: ["stock", "stock number", "stock #", "stock no", "stocknumber", "stock_no", "stock_number"] },
  { key: "source_key", label: "Feed ID", aliases: ["id", "vehicle id", "feed id", "listing id", "source id"] },
  { key: "year", label: "Year", aliases: ["year", "model year", "yr"] },
  { key: "make", label: "Make", aliases: ["make", "manufacturer", "brand"] },
  { key: "model", label: "Model", aliases: ["model"] },
  { key: "trim_level", label: "Trim", aliases: ["trim", "trim level", "series", "trim_level"] },
  { key: "body_style", label: "Body style", aliases: ["body", "body style", "body type", "bodystyle", "body_style", "type", "vehicle type"] },
  { key: "exterior_color", label: "Exterior color", aliases: ["exterior color", "ext color", "color", "exterior", "exterior_color"] },
  { key: "interior_color", label: "Interior color", aliases: ["interior color", "int color", "interior", "interior_color"] },
  { key: "mileage", label: "Mileage", aliases: ["mileage", "miles", "odometer", "odometer reading"] },
  { key: "price", label: "Price", aliases: ["price", "selling price", "sale price", "internet price", "list price", "asking price"] },
  { key: "msrp", label: "MSRP", aliases: ["msrp", "retail price", "sticker"] },
  { key: "condition", label: "Condition", aliases: ["condition", "new/used", "new used", "new_used"] },
  { key: "status", label: "Status", aliases: ["status", "vehicle status", "availability"] },
  { key: "engine", label: "Engine", aliases: ["engine", "engine description"] },
  { key: "transmission", label: "Transmission", aliases: ["transmission", "trans"] },
  { key: "drivetrain", label: "Drivetrain", aliases: ["drivetrain", "drive train", "drive", "drive type"] },
  { key: "fuel_type", label: "Fuel", aliases: ["fuel", "fuel type", "fuel_type"] },
  { key: "description", label: "Description", aliases: ["description", "comments", "notes", "dealer comments", "autowriter description"] },
  { key: "source_photo_urls", label: "Photo URLs (feed)", aliases: ["photo url list", "photo urls", "photo url", "image urls", "imagelist", "image list", "photos"] },
  { key: "source_updated_at", label: "Feed updated at", aliases: ["updated", "last updated", "updated at", "modified", "date modified"] },
];

export type Mapping = Partial<Record<ImportField, number>>; // field -> column index

export type RowError = { row: number; field: string; message: string };
export type ValidRow = { row_number: number; data: Partial<Record<Exclude<ImportField, "source_photo_urls">, string | number>> & { source_photo_urls?: string[] } };

/** RFC 4180 CSV parser: quoted fields, escaped quotes, embedded commas/newlines, CRLF. */
export function parseCSV(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inQuotes) {
      if (c === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field); field = "";
      rows.push(row); row = [];
    } else field += c;
  }
  if (inQuotes) throw new Error("CSV contains an unclosed quoted field. Export the file again before importing.");
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim() !== ""));
}

const norm = (h: string) => h.toLowerCase().replace(/[_\-]+/g, " ").replace(/\s+/g, " ").trim();

export function autoMap(headers: string[]): Mapping {
  const m: Mapping = {};
  const used = new Set<number>();
  for (const f of IMPORT_FIELDS) {
    const idx = headers.findIndex((h, i) => !used.has(i) && f.aliases.map(norm).includes(norm(h)));
    if (idx >= 0) { m[f.key] = idx; used.add(idx); }
  }
  return m;
}

const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/;
const STATUS_MAP: Record<string, string> = {
  available: "available", active: "available", "in stock": "available", instock: "available",
  pending: "pending", "sale pending": "pending", hold: "pending",
  sold: "sold", "in transit": "in_transit", in_transit: "in_transit", transit: "in_transit", hidden: "hidden",
};
const COND_MAP: Record<string, string> = {
  new: "new", n: "new", used: "used", u: "used", "pre-owned": "used", preowned: "used",
  cpo: "cpo", certified: "cpo", "certified pre-owned": "cpo",
};

const toNumber = (v: string) => {
  const cleaned = v.replace(/[$,\s]/g, "");
  if (cleaned === "") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : NaN;
};

export function validateRows(rows: string[][], mapping: Mapping, startRow = 2) {
  const valid: ValidRow[] = [];
  const errors: RowError[] = [];
  const seenVin = new Map<string, number>();
  const seenStock = new Map<string, number>();
  const duplicates: { row: number; firstRow: number; key: string }[] = [];

  rows.forEach((cells, i) => {
    const rowNum = startRow + i;
    const get = (f: ImportField) => {
      const idx = mapping[f];
      return idx === undefined ? "" : (cells[idx] ?? "").trim();
    };
    const data: ValidRow["data"] = {};
    const errs: RowError[] = [];

    const vin = get("vin").toUpperCase().replace(/\s/g, "");
    const stock = get("stock_number").toUpperCase();
    if (!vin && !stock) errs.push({ row: rowNum, field: "vin", message: "Row needs a VIN or stock number" });
    if (vin) {
      if (!VIN_RE.test(vin)) errs.push({ row: rowNum, field: "vin", message: `VIN "${vin}" must be 17 letters/digits without I, O, or Q` });
      else data.vin = vin;
    }
    if (stock) data.stock_number = stock;

    for (const f of ["year", "mileage", "price", "msrp"] as const) {
      const raw = get(f);
      if (!raw) continue;
      const n = toNumber(raw);
      if (n === null) continue;
      if (Number.isNaN(n) || n < 0) { errs.push({ row: rowNum, field: f, message: `${f} "${raw}" is not a valid number` }); continue; }
      if (f === "year" && (!Number.isInteger(n) || n < 1900 || n > 2100)) { errs.push({ row: rowNum, field: f, message: `Year "${raw}" is out of range` }); continue; }
      data[f] = f === "year" || f === "mileage" ? Math.round(n) : Math.round(n * 100) / 100;
    }

    const status = get("status");
    if (status) {
      const statusKey = status.toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
      const s = STATUS_MAP[statusKey];
      if (!s) errs.push({ row: rowNum, field: "status", message: COND_MAP[status.toLowerCase()] ? "New/Used is condition, not availability. Map it to Condition; map a separate availability field to Status." : `Unknown status "${status}"` });
      else data.status = s;
    }
    const cond = get("condition");
    if (cond) {
      const c = COND_MAP[cond.toLowerCase()];
      if (!c) errs.push({ row: rowNum, field: "condition", message: `Unknown condition "${cond}"` });
      else data.condition = c;
    }
    const updated = get("source_updated_at");
    if (updated) {
      const d = new Date(updated);
      if (Number.isNaN(d.getTime())) errs.push({ row: rowNum, field: "source_updated_at", message: `Date "${updated}" is not valid` });
      else data.source_updated_at = d.toISOString();
    }
    for (const f of ["source_key", "make", "model", "trim_level", "body_style", "exterior_color", "interior_color", "engine", "transmission", "drivetrain", "fuel_type", "description", "external_vehicle_id", "external_dealer_id", "original_vehicle_url"] as const) {
      const v = get(f);
      if (v) data[f] = v.slice(0, f === "description" ? 5000 : f === "original_vehicle_url" ? 2000 : 200);
    }

    const photos = parseSourcePhotoUrls(get("source_photo_urls")).urls;
    if (photos.length) data.source_photo_urls = photos;

    if (errs.length) { errors.push(...errs); return; }

    // In-file duplicates are still sent so the server records a reviewable conflict.
    const dupOf = (vin && seenVin.get(vin)) || (stock && seenStock.get(stock));
    if (dupOf) duplicates.push({ row: rowNum, firstRow: dupOf, key: vin || stock });
    else {
      if (vin) seenVin.set(vin, rowNum);
      if (stock) seenStock.set(stock, rowNum);
    }
    valid.push({ row_number: rowNum, data });
  });

  return { valid, errors, duplicates };
}

export function errorsToCSV(errors: RowError[]): string {
  const esc = (v: string | number) => { let s = String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
  return ["row,field,message", ...errors.map((e) => [e.row, e.field, e.message].map(esc).join(","))].join("\n");
}

export async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Browser-only helper to download generated text as a file. */
export function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}
