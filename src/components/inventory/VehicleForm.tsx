import { useState, type FormEvent } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { CONDITION_LABELS, STATUS_LABELS, type Vehicle } from "@/lib/inventory/queries";

export type VehicleInput = {
  vin: string | null; stock_number: string | null; year: number | null; make: string | null; model: string | null;
  trim_level: string | null; body_style: string | null; exterior_color: string | null; interior_color: string | null;
  mileage: number | null; price: number | null; msrp: number | null; condition: string; status: string;
  engine: string | null; transmission: string | null; drivetrain: string | null; fuel_type: string | null;
  description: string | null; location_id: string | null; specs_verified: boolean;
};

/** Fields that a reimport may overwrite; editing them on an imported vehicle records a manual override. */
export const OVERRIDABLE: (keyof VehicleInput)[] = [
  "vin", "stock_number", "year", "make", "model", "trim_level", "body_style", "exterior_color", "interior_color",
  "mileage", "price", "msrp", "condition", "status", "engine", "transmission", "drivetrain", "fuel_type", "description",
];

const TEXT: [keyof VehicleInput, string][] = [
  ["make", "Make"], ["model", "Model"], ["trim_level", "Trim"], ["body_style", "Body style"],
  ["exterior_color", "Exterior color"], ["interior_color", "Interior color"], ["engine", "Engine"],
  ["transmission", "Transmission"], ["drivetrain", "Drivetrain"], ["fuel_type", "Fuel"],
];
const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/;
const sel = "h-9 w-full rounded-md border bg-background px-2 text-sm";

export function VehicleForm({ initial, locations, onSubmit, submitLabel, readOnly }: {
  initial?: Vehicle | null; locations: { id: string; name: string }[];
  onSubmit: (v: VehicleInput) => Promise<void>; submitLabel: string; readOnly?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const s = (k: string) => { const v = String(f.get(k) ?? "").trim(); return v === "" ? null : v; };
    const n = (k: string) => { const v = s(k); if (v == null) return null; const x = Number(v.replace(/[$,]/g, "")); if (!Number.isFinite(x) || x < 0) throw new Error(`${k} must be a positive number`); return x; };
    try {
      const vin = s("vin")?.toUpperCase().replace(/\s/g, "") ?? null;
      const stock = s("stock_number")?.toUpperCase() ?? null;
      if (!vin && !stock) throw new Error("Enter a VIN or a stock number.");
      if (vin && !VIN_RE.test(vin)) throw new Error("VIN must be 17 letters/digits without I, O, or Q.");
      const year = n("year");
      if (year != null && (year < 1900 || year > 2100 || !Number.isInteger(year))) throw new Error("Year is out of range.");
      const input: VehicleInput = {
        vin, stock_number: stock, year, mileage: n("mileage") == null ? null : Math.round(n("mileage")!), price: n("price"), msrp: n("msrp"),
        make: s("make"), model: s("model"), trim_level: s("trim_level"), body_style: s("body_style"),
        exterior_color: s("exterior_color"), interior_color: s("interior_color"), engine: s("engine"),
        transmission: s("transmission"), drivetrain: s("drivetrain"), fuel_type: s("fuel_type"),
        description: s("description"), condition: s("condition") ?? "used", status: s("status") ?? "available",
        location_id: s("location_id"), specs_verified: f.get("specs_verified") === "on",
      };
      setErr(null); setBusy(true);
      await onSubmit(input);
    } catch (x) {
      setErr(x instanceof Error ? x.message : String(x));
    } finally { setBusy(false); }
  }

  const d = (k: keyof Vehicle) => (initial?.[k] ?? "") as string | number;
  const field = (k: keyof VehicleInput, label: string, extra: Record<string, unknown> = {}) => (
    <div className="space-y-1">
      <Label htmlFor={k}>{label}{initial?.manual_overrides.includes(k) && <span className="ml-1 text-xs text-primary">(manual)</span>}</Label>
      <Input id={k} name={k} defaultValue={d(k as keyof Vehicle)} disabled={readOnly} {...extra} />
    </div>
  );

  return (
    <form onSubmit={submit} className="space-y-6">
      <fieldset className="grid gap-4 sm:grid-cols-3" disabled={readOnly}>
        <legend className="mb-2 font-semibold">Identity</legend>
        {field("vin", "VIN", { className: "font-mono uppercase", maxLength: 17 })}
        {field("stock_number", "Stock #")}
        <div className="space-y-1">
          <Label htmlFor="location_id">Location</Label>
          <select id="location_id" name="location_id" className={sel} defaultValue={initial?.location_id ?? locations[0]?.id ?? ""}>
            <option value="">No location</option>
            {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
        </div>
      </fieldset>
      <fieldset className="grid gap-4 sm:grid-cols-3" disabled={readOnly}>
        <legend className="mb-2 font-semibold">Vehicle</legend>
        {field("year", "Year", { inputMode: "numeric" })}
        {TEXT.map(([k, l]) => <div key={k}>{field(k, l)}</div>)}
        {field("mileage", "Mileage", { inputMode: "numeric" })}
      </fieldset>
      <fieldset className="grid gap-4 sm:grid-cols-4" disabled={readOnly}>
        <legend className="mb-2 font-semibold">Price & status</legend>
        {field("price", "Price ($)", { inputMode: "decimal" })}
        {field("msrp", "MSRP ($)", { inputMode: "decimal" })}
        <div className="space-y-1">
          <Label htmlFor="condition">Condition</Label>
          <select id="condition" name="condition" className={sel} defaultValue={initial?.condition ?? "used"}>
            {Object.entries(CONDITION_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="status">Status</Label>
          <select id="status" name="status" className={sel} defaultValue={initial?.status ?? "available"}>
            {Object.entries(STATUS_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
      </fieldset>
      <fieldset disabled={readOnly} className="space-y-3">
        <div className="space-y-1">
          <Label htmlFor="description">Description</Label>
          <Textarea id="description" name="description" rows={4} defaultValue={initial?.description ?? ""} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="specs_verified" defaultChecked={initial?.specs_verified ?? false} />
          Specs verified by staff (only verified specs will be shown to customers or D.A.I.V.E.)
        </label>
      </fieldset>
      {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
      {!readOnly && <Button type="submit" disabled={busy}>{busy ? "Saving…" : submitLabel}</Button>}
    </form>
  );
}
