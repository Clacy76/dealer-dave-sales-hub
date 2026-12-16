import { describe, expect, it } from "vitest";
import { autoMap, inspectCSV, MEBIBYTE, parseCSV, planPartialImport, receivedSizeNote, validateRows } from "./csv";
import { parseFeed } from "@/lib/feeds/parse";

/** Synthetic feed shaped like the reported one: 29 headers, a long multiline quoted "Autowriter Description" with commas and escaped quotes. No real vehicles. */
export const HEADERS = ["DealerID", "VIN", "Stock Number", "Year", "Make", "Model", "Trim", "Body Style", "Exterior Color", "Interior Color", "Mileage", "Price", "MSRP", "New/Used", "Engine", "Transmission",
  "Drivetrain", "Fuel Type", "Doors", "Cylinders", "City MPG", "Highway MPG", "Certified", "Date In Stock", "Photo Url List", "Options", "Autowriter Description", "Video Url", "Last Updated"];
const A = "ABCDEFGHJKLMNPRSTUVWXYZ0123456789";
const vin = (i: number) => "1FX" + Array.from({ length: 14 }, (_, k) => A[(i * 7 + k * 13 + Math.floor(i / 33) * (k + 1)) % 33]).join("");
export function syntheticRow(i: number, descChars: number): string {
  const desc = `Synthetic vehicle ${i}, "one owner"\nLine two, with commas, and a quote: "clean".\n` + "Feature text, more words. ".repeat(Math.ceil(descChars / 26)).slice(0, descChars);
  const cells = ["SYNTH1", vin(i), `SY${String(i).padStart(5, "0")}`, "2024", "Synthetic", "Model " + (i % 9), "SE", "SUV", "Blue", "Black", String(10000 + i), String(20000 + i), String(22000 + i), "Used", "2.0L", "Automatic",
    "AWD", "Gas", "4", "4", "22", "30", "No", "2026-12-01", `https://photos.example.test/${i}/1.jpg|https://photos.example.test/${i}/2.jpg`, "Option A, Option B", desc, "", "2026-12-16"];
  return cells.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",");
}
export function syntheticFeed(rows: number, descChars = 7600): string { return [HEADERS.join(","), ...Array.from({ length: rows }, (_, i) => syntheticRow(i + 1, descChars))].join("\r\n") + "\r\n"; }
const bytes = (s: string) => new TextEncoder().encode(s).byteLength;

describe("large and truncated inventory files", () => {
  const full = syntheticFeed(200);
  it("reads a valid feed well over 1 MiB in full, with multiline text and escaped quotes intact", () => {
    expect(bytes(full)).toBeGreaterThan(1.4 * MEBIBYTE);
    const rows = parseCSV(full);
    expect(rows).toHaveLength(201);
    expect(rows.every((r) => r.length === 29)).toBe(true);
    expect(rows[200]![26]).toContain('Synthetic vehicle 200, "one owner"\nLine two, with commas, and a quote: "clean".');
    const checked = validateRows(rows.slice(1), autoMap(rows[0]!));
    expect(checked.valid).toHaveLength(200); expect(checked.errors).toEqual([]);
    expect(inspectCSV(full).incomplete).toBeNull();
  });
  it("feeds read the same large file completely", () => {
    const parsed = parseFeed(full, "csv");
    expect(parsed.rows).toHaveLength(200); expect(parsed.headers).toHaveLength(29);
  });

  const cut = full.slice(0, MEBIBYTE); // ASCII fixture: characters equal bytes
  it("the counterpart cut at exactly 1,048,576 bytes is refused by the strict parser and by feeds", () => {
    expect(bytes(cut)).toBe(1_048_576);
    expect(() => parseCSV(cut)).toThrow("unclosed quoted field");
    expect(() => parseFeed(cut, "csv")).toThrow("unclosed quoted field");
  });
  it("reports exactly what arrived: complete rows, the unfinished last row, and nothing guessed", () => {
    const seen = inspectCSV(cut);
    const complete = seen.rows.length - 1;
    expect(complete).toBeGreaterThan(100); expect(complete).toBeLessThan(200);
    expect(seen.rows).toEqual(parseCSV(full).slice(0, complete + 1));
    expect(seen.incomplete!.fieldsRead).toBe(26); // ended inside column 27, "Autowriter Description"
    const plan = planPartialImport(seen);
    if (!plan.ok) throw new Error(plan.reason);
    expect(plan).toMatchObject({ completeRows: complete, skippedRows: 1, skippedVehicleRow: complete + 1, skippedFileRow: complete + 2 });
    expect(plan.rows.flat().join("")).not.toContain(`Synthetic vehicle ${complete + 1},`);
    expect(validateRows(plan.rows.slice(1), autoMap(plan.rows[0]!)).valid).toHaveLength(complete);
  });
  it("says when the size is an exact MiB multiple, and only then", () => {
    expect(receivedSizeNote(1_048_576)).toContain("exactly 1 MiB");
    expect(receivedSizeNote(1_048_577)).toBe("1,048,577 bytes were received and read in full.");
  });

  it("does not offer complete-rows-only when the damage is not just the last row", () => {
    // A quote opened mid-file and never closed swallows every later vehicle: far more than one row, so it is refused.
    const big = inspectCSV("a,b,c\n" + "1,2,3\n".repeat(5) + '4,"open,5\n' + "7,8,9\n".repeat(3000));
    expect(big.incomplete).not.toBeNull(); expect(planPartialImport(big).ok).toBe(false);
    const ragged = inspectCSV(`a,b,c\n1,2,3\n4,5\n6,"unfinished`);
    expect(planPartialImport(ragged)).toMatchObject({ ok: false });
    expect(planPartialImport(inspectCSV(`a,b,c\n"unfinished`)).ok).toBe(false);
    expect(planPartialImport(inspectCSV("a,b\n1,2\n")).ok).toBe(false);
  });
  it("still accepts a quoted last field with no final newline", () => {
    expect(parseCSV('a,b\n1,"x, ""y""\nz"')).toEqual([["a", "b"], ["1", 'x, "y"\nz']]);
  });
});
