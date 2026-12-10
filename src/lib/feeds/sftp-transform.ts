import { autoMapFeed, mappingToNames, mappingFromNames, missingRequired, parseFeed } from "./parse";
import { validateRows } from "@/lib/inventory/csv";

/** Uses the manual CSV pipeline without committing any inventory. */
export function transformSftpPreview(text: string, mapping: Record<string, string>) {
  const parsed = parseFeed(text, "auto");
  const suggested = mappingToNames(autoMapFeed(parsed.headers), parsed.headers);
  const selected = Object.keys(mapping).length ? mapping : suggested;
  const transformed = validateRows(parsed.rows, mappingFromNames(selected, parsed.headers));
  return { headers: parsed.headers.slice(0, 200), suggested, totalRows: parsed.rows.length,
    valid: transformed.valid.length, errors: transformed.errors.slice(0, 50), errorCount: transformed.errors.length,
    duplicates: transformed.duplicates.length, missing: missingRequired(selected),
    transformedSample: transformed.valid.slice(0, 5) };
}