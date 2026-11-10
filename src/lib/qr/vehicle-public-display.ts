import type { PublicVehicleView } from "./vehicle-public";
export const PRICE_DISCLOSURE = "Price, if shown, is the dealer's listed price before taxes, title, registration and dealer fees. Availability and price must be confirmed with the dealership. Not a financing offer or credit approval.";
/** Display rows for the customer page; only supplied fields, nothing estimated. */
export function detailLines(v: PublicVehicleView): [string, string][] {
  const rows: [string, string | null][] = [["Trim", v.trim], ["Condition", v.condition], ["Stock #", v.stock], ["VIN", v.vin], ["Interior", v.interior],
    ["MSRP", v.msrp ? v.msrp.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }) : null], ["Specs", v.specs.join(" · ") || null]];
  return rows.filter((r): r is [string, string] => !!r[1]);
}
