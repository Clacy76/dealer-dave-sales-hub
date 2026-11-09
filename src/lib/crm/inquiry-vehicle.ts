export type InquiryVehicle = { vehicle_id?: string | null; facts?: unknown };

/** Explicit inquiry null means no selection; never inherit the previous customer's A.
 * Saved QR facts bridge old schema safely until nullable conversations.vehicle_id exists.
 */
export function inquiryVehicleId(inquiry: InquiryVehicle | null | undefined, legacyVehicle: string | null): string | null {
  if (!inquiry) return legacyVehicle;
  if (Object.prototype.hasOwnProperty.call(inquiry, "vehicle_id")) return inquiry.vehicle_id ?? null;
  const facts = inquiry.facts;
  if (!facts || typeof facts !== "object") return null;
  const submission = (facts as Record<string, unknown>)["submission"];
  if (!submission || typeof submission !== "object") return null;
  const id = (submission as Record<string, unknown>)["vehicleId"];
  return typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ? id : null;
}