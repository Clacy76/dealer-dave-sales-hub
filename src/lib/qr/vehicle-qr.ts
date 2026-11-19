import { isQrToken, permanentQrPath } from "./safe-target";

/** Customer-facing host for printed vehicle QR. Must be a published, publicly reachable https origin. */
export const PUBLIC_VEHICLE_QR_ORIGIN = "https://newlook.dealeriq.co";
/** Hard lock: flip only after the origin is published, a phone scan resolves the exact vehicle, and Dave vehicle chat is approved. */
export const PUBLIC_VEHICLE_QR_LIVE = true; // Owner approved Nov 9 2026 after newlook.dealeriq.co/v/<token> verified live.

export type VehicleQrState =
  | { kind: "ready"; url: string }
  | { kind: "blocked"; plannedUrl: string | null; reasons: string[] };

export function vehicleQrState(token: string | null | undefined, live = PUBLIC_VEHICLE_QR_LIVE, origin = PUBLIC_VEHICLE_QR_ORIGIN): VehicleQrState {
  const okOrigin = /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}$/i.test(origin) && !/lovable\.(app|dev)|localhost|preview/i.test(origin);
  const okToken = !!token && isQrToken(token);
  const plannedUrl = okOrigin && okToken ? `${origin}${permanentQrPath(token!)}?src=qr` : null;
  const reasons: string[] = [];
  if (!okToken) reasons.push("This vehicle has no valid permanent public code.");
  if (!okOrigin) reasons.push("No verified public customer address is configured.");
  if (!live) reasons.push("The customer address isn't live yet. The app hasn't been published, so a phone scan would not open anything.", "Scanning a vehicle code doesn't open D.A.I.V.E. with that vehicle yet. That customer page still needs your approval.");
  return live && plannedUrl ? { kind: "ready", url: plannedUrl } : { kind: "blocked", plannedUrl, reasons };
}
