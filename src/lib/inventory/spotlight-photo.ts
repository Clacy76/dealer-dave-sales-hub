export type ScopedPhoto = { storage_path: string; approved: boolean; caption: string | null; position: number };

/** A metadata association cannot turn a synthetic swatch into a VIN photograph. */
export function spotlightPhotoCandidates(photos: ScopedPhoto[], dealerId: string, vehicleId: string, testInventory = false) {
  if (testInventory) return [];
  const prefix = `${dealerId}/${vehicleId}/`;
  return photos.filter(p => p.approved && p.storage_path.startsWith(prefix) && !p.storage_path.includes("..") && !/^SYNTHETIC SAMPLE/i.test(p.caption ?? ""))
    .sort((a, b) => a.position - b.position);
}

export function photoRecovery(attempts: number): "refresh" | "unavailable" {
  return attempts < 1 ? "refresh" : "unavailable";
}