import { z } from "zod";
import { parseCSV, validateRows } from "./csv";
import { mappingFromNames } from "../feeds/parse";

export const dailyPolicySchema = z.object({
  enabled: z.boolean(), updatePrice: z.boolean(), updateMileage: z.boolean(),
  addNew: z.boolean(), presentAvailable: z.boolean(), flagMissing: z.boolean(),
  photos: z.enum(["off", "covers", "galleries"]), autoApprove: z.boolean(),
  confirmation: z.string().max(100),
}).strict().refine(d => !d.enabled || d.confirmation === (d.autoApprove ? "ENABLE DAILY HILINE SYNC AND AUTO APPROVE PHOTOS" : "ENABLE DAILY HILINE SYNC"), "Daily policy confirmation required")
  .refine(d => !d.autoApprove || d.confirmation === "ENABLE DAILY HILINE SYNC AND AUTO APPROVE PHOTOS", "Separate automatic display approval required");

export function prepareDailyRows(text: string, headers: string[], mapping: Record<string, string>) {
  const [actual, ...rows] = parseCSV(text);
  if (JSON.stringify(actual) !== JSON.stringify(headers)) throw new Error("Saved headers changed");
  const dealer = headers.indexOf("DealerId");
  if (dealer < 0 || rows.some(r => r.length !== headers.length || r[dealer]?.trim() !== "HiLineMotors")) throw new Error("Dealer identity mismatch");
  const result = validateRows(rows, mappingFromNames(mapping, headers));
  if (rows.length < 3 || rows.length > 5000 || result.errors.length || result.duplicates.length || result.valid.some(r => !r.data.vin || !r.data.stock_number)) throw new Error("Complete valid VIN and stock snapshot required");
  return result.valid;
}

export function centralDeliveryDay(iso: string, now = new Date()) {
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" });
  const modified = new Date(iso);
  return Number.isFinite(modified.getTime()) && modified <= now && fmt.format(modified) === fmt.format(now);
}

/** Status shown while the bridge reports an older file: what it saw and when, so a stalled upstream delivery is visible. Signed values only. */
export function waitingNote(iso: string, bytes: number, now = new Date()) {
  const modified = new Date(iso);
  const seen = Number.isFinite(modified.getTime()) && modified <= now ? `file on the DealerSync receiving server last changed ${modified.toISOString().slice(0, 19)}Z (${bytes.toLocaleString("en-US")} bytes)` : "file time not readable";
  return `Waiting for today's Central-time DealerSync delivery; ${seen}; bridge checked ${now.toISOString().slice(0, 19)}Z; no inventory changed`;
}
