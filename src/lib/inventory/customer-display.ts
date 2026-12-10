/** Pure rules for the owner-only "Show to customers" control. Never authorizes by itself; the server re-checks owner role under RLS. */
import { isDealerOwner } from "@/lib/team/roles";

export type DisplayVehicle = { status: string; missing_since: string | null; public_visible: boolean };
export const isOwner = (roles: readonly string[]) => isDealerOwner(roles);
/** Turning display ON requires active inventory (available, not missing). Turning OFF is always allowed. */
export function customerDisplayBlocker(v: DisplayVehicle, next: boolean): string | null {
  if (!next) return null;
  if (v.status !== "available") return "Only vehicles marked Available can be shown to customers.";
  if (v.missing_since) return "This vehicle is missing from the latest import. Confirm it is still here first.";
  return null;
}
/** What the customer QR page shows; mirrors publicVehicleView (price/photos only when public and available). */
export const customerSeesPriceAndPhotos = (v: DisplayVehicle) => v.public_visible && v.status === "available" && !v.missing_since;
