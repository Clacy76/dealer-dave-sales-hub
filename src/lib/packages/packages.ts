/** Tenant product packages. Missing configuration always means premium (current behavior). */
export type PackageKey = "premium" | "independent_base";
export type BrandConfig = { key: string; name: string; logoUrl: string | null; workingLabelOnly: boolean };

/** Neutral placeholder brand for the lower-cost product; final name/logo not chosen. Never market as a DealerIQ tier. */
export const INDEPENDENT_BASE_BRAND: BrandConfig = { key: "independent_base", name: "Independent Base", logoUrl: null, workingLabelOnly: true };

/** Base assignment stays locked until every premium route and server action enforces entitlements (DB CHECK also blocks it). */
export const BASE_ASSIGNMENT_ENABLED = false;

export type Feature =
  | "inventory" | "customers" | "leads" | "appointments" | "followup_reminders" | "reports" | "printing"
  | "theme_switcher" | "sales_desk" | "vehicle_qr_ai" | "walkaround" | "take_dave" | "voice_ai" | "website_ai"
  | "autonomous_followup" | "ai_deals" | "service_ai" | "auction_ai" | "premium_modules";

const BASE: ReadonlySet<Feature> = new Set(["inventory", "customers", "leads", "appointments", "followup_reminders", "reports", "printing"]);

export function normalizePackage(p: string | null | undefined): PackageKey {
  return p === "independent_base" ? "independent_base" : "premium";
}
export function hasFeature(pkg: string | null | undefined, f: Feature): boolean {
  return normalizePackage(pkg) === "premium" ? true : BASE.has(f);
}
export const BASE_PREVIEW_NAV: { label: string; feature: Feature }[] = [
  { label: "Inventory & Photos", feature: "inventory" },
  { label: "Customers & Notes", feature: "customers" },
  { label: "Lead Pipeline", feature: "leads" },
  { label: "Calendar & Reminders", feature: "appointments" },
  { label: "Reports", feature: "reports" },
  { label: "Window Stickers & Buyers Guides", feature: "printing" },
];
