export type PublicVehicleView = { title: string; trim: string | null; vin: string | null; stock: string | null; mileage: number | null; price: number | null; msrp: number | null; color: string | null; interior: string | null; condition: string | null; available: boolean; specs: string[]; options: string[]; photos: string[] };
export const vehicleAvailable = (v: Record<string, unknown>) => v["status"] === "available" && v["missing_since"] == null;
export const vehiclePhotosVisible = (v: Record<string, unknown>) => vehicleAvailable(v) && v["public_visible"] === true;
const str = (x: unknown) => (typeof x === "string" && x.trim() ? x.trim() : null);
const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x > 0 ? x : null);
export function parseOptions(x: unknown): string[] {
  const arr = Array.isArray(x) ? x : typeof x === "string" ? x.split(/[|;\n]/) : [];
  return [...new Set(arr.map((o) => (typeof o === "string" ? o.trim() : "")).filter((o) => o && o.length <= 80))].slice(0, 24);
}
/** Pure mapping: printed retail approval is server-verified and never grants photo/MSRP visibility. */
export function publicVehicleView(v: Record<string, unknown>, photos: string[], printedPriceApproved = false): PublicVehicleView {
  const pub = v["public_visible"] === true;
  return {
    title: [v["year"], v["make"], v["model"]].filter(Boolean).join(" ") || "Vehicle",
    trim: str(v["trim_level"]), vin: str(v["vin"]), stock: str(v["stock_number"]), mileage: typeof v["mileage"] === "number" ? (v["mileage"] as number) : null,
    price: pub || (printedPriceApproved && vehicleAvailable(v)) ? num(v["price"]) : null, msrp: pub ? num(v["msrp"]) : null, color: str(v["exterior_color"]), interior: str(v["interior_color"]), condition: str(v["condition"]),
    available: vehicleAvailable(v),
    specs: [v["engine"], v["transmission"], v["drivetrain"], v["fuel_type"]].map(str).filter((s): s is string => !!s),
    options: parseOptions(v["listed_options"]), photos: vehiclePhotosVisible(v) ? photos : [],
  };
}
