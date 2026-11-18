import { IMPORT_FIELDS, parseCSV, validateRows, type ImportField, type Mapping } from "./csv";
import { dealerScopeErrors, inventoryDiff, type InventoryIdentity } from "./review";

export const DEALERSYNC_FILE_NAME = "dealersync-dealeriq.csv";
export const DEALERSYNC_IMPORT_MAX_BYTES = 10 * 1024 * 1024;

export type DealerSyncDiff = ReturnType<typeof inventoryDiff>;

/** Revalidates the exact owner-reviewed file on the server. Photo targets are never selected. */
export function prepareDealerSyncImport(
  input: { fileName: string; fileText: string; mapping: Mapping },
  existing: InventoryIdentity[],
) {
  if (input.fileName !== DEALERSYNC_FILE_NAME) throw new Error(`Choose the authorized ${DEALERSYNC_FILE_NAME} file.`);
  if (new TextEncoder().encode(input.fileText).byteLength > DEALERSYNC_IMPORT_MAX_BYTES) throw new Error("CSV exceeds 10 MB.");
  const parsed = parseCSV(input.fileText);
  const headers = parsed[0] ?? [];
  const body = parsed.slice(1);
  if (!headers.length || !body.length) throw new Error("The CSV has no inventory rows.");
  if (body.length > 5000) throw new Error("Import is limited to 5,000 vehicle rows.");

  const allowed = new Set(IMPORT_FIELDS.map(field => field.key));
  for (const [key, index] of Object.entries(input.mapping)) {
    if (!allowed.has(key as ImportField) || !Number.isInteger(index) || index < 0 || index >= headers.length) {
      throw new Error("A selected column is invalid. Review the mapping again.");
    }
  }
  if (input.mapping.vin === undefined && input.mapping.stock_number === undefined) throw new Error("Map VIN or Stock # before importing.");

  if (headers.filter(h => /^(dealer[\s_-]*id|dealership[\s_-]*id)$/i.test(h.trim())).length !== 1) throw new Error("One exact DealerID column is required for HiLine.");
  const result = validateRows(body, input.mapping);
  if (result.errors.length || result.duplicates.length || result.valid.length !== body.length) {
    throw new Error("Every row must be valid and unique before the owner import can continue.");
  }
  const scopeErrors = dealerScopeErrors(headers, body, "HiLineMotors");
  if (scopeErrors.length) throw new Error("The file contains a missing or different DealerID.");
  const diff = inventoryDiff(result.valid, existing);
  if (diff.conflicts) throw new Error("Resolve VIN/stock identity conflicts before importing.");

  return {
    headers,
    rows: result.valid,
    errors: result.errors,
    totalRows: body.length,
    diff,
    mode: "snapshot" as const,
    mappingByHeader: Object.fromEntries(Object.entries(input.mapping).map(([key, index]) => [key, headers[index]])),
  };
}

export function sameDealerSyncDiff(a: DealerSyncDiff, b: DealerSyncDiff) {
  return a.adds === b.adds && a.priceChanges === b.priceChanges && a.statusChanges === b.statusChanges
    && a.same === b.same && a.conflicts === b.conflicts && a.notInFeed === b.notInFeed;
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>)
      .sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, canonical(item)]));
  }
  return value;
}

/** Stable checksum for the complete exported vehicle records, independent of JSON key order. */
export async function vehicleBackupFingerprint(vehicles: readonly unknown[]) {
  return (await import("./csv")).sha256(JSON.stringify(canonical(vehicles)));
}
