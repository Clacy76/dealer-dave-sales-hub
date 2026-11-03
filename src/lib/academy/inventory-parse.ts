import { vehicles, type Vehicle } from "./vehicles";

export type InventoryRow = {
  vin: string | null; stock_no: string | null; year: number | null; make: string; model: string;
  trim: string | null; color: string | null; price: number | null; mileage: number | null;
};

const aliases: Record<string, string> = { chevy: "chevrolet", mercedes: "mercedes-benz", vw: "volkswagen", "land-rover": "land rover" };
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 -]/g, "").trim();

/** Find the library vehicle that best matches an inventory make/model. */
export function matchVehicle(make: string, model: string): Vehicle | undefined {
  const mk = aliases[norm(make)] ?? norm(make);
  const md = norm(model).replace(/-/g, "");
  const candidates = vehicles.filter((v) => v.make.toLowerCase() === mk);
  return (
    candidates.find((v) => norm(v.model).replace(/-/g, "").startsWith(md)) ??
    candidates.find((v) => md.startsWith(norm(v.model).split(" ")[0]!.replace(/-/g, ""))) ??
    candidates.find((v) => norm(v.model).replace(/-/g, "").includes(md.split(" ")[0] ?? "~"))
  );
}

const pick = (row: Record<string, string>, keys: string[]) => {
  for (const k of Object.keys(row)) if (keys.includes(k.toLowerCase().replace(/[^a-z]/g, ""))) return row[k]?.trim() || null;
  return null;
};
const num = (s: string | null) => (s ? Number(s.replace(/[^0-9.]/g, "")) || null : null);

/** Map a loosely-named record (CSV row or feed item) to an inventory row. */
export function toInventoryRow(r: Record<string, unknown>): InventoryRow | null {
  const row = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v == null ? "" : String(v)]));
  const make = pick(row, ["make", "manufacturer", "brand"]);
  const model = pick(row, ["model", "modelname"]);
  if (!make || !model) return null;
  return {
    vin: pick(row, ["vin", "vinnumber"])?.toUpperCase() ?? null,
    stock_no: pick(row, ["stock", "stockno", "stocknumber", "stocknum"]),
    year: num(pick(row, ["year", "modelyear"])),
    make, model,
    trim: pick(row, ["trim", "series", "trimlevel"]),
    color: pick(row, ["color", "exteriorcolor", "extcolor", "exterior"]),
    price: num(pick(row, ["price", "saleprice", "internetprice", "askingprice", "msrp", "listprice"])),
    mileage: num(pick(row, ["mileage", "miles", "odometer"])),
  };
}

/** Minimal CSV parser supporting quoted fields. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let cur: string[] = [], field = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { cur.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      cur.push(field); field = "";
      if (cur.some((x) => x.trim())) rows.push(cur);
      cur = [];
    } else field += c;
  }
  cur.push(field);
  if (cur.some((x) => x.trim())) rows.push(cur);
  const [head, ...body] = rows;
  if (!head) return [];
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), r[i] ?? ""])));
}

/** Quiz for an inventory unit: lot facts plus library specs when matched. */
export function buildInventoryQuiz(item: InventoryRow, v?: Vehicle) {
  const qs: { q: string; options: string[]; answer: number }[] = [];
  const three = (correct: string, a: string, b: string, seed: number) => {
    const options = [a, b]; const answer = seed % 3; options.splice(answer, 0, correct); return { options, answer };
  };
  if (item.price) {
    const p = Math.round(item.price);
    qs.push({ q: `What is this ${item.model}'s price on our lot?`, ...three(`$${p.toLocaleString()}`, `$${Math.round(p * 0.9).toLocaleString()}`, `$${Math.round(p * 1.12).toLocaleString()}`, Math.floor(p / 7)) });
  }
  if (item.mileage) {
    qs.push({ q: "How many miles are on it?", ...three(item.mileage.toLocaleString(), Math.round(item.mileage * 0.7 + 3000).toLocaleString(), Math.round(item.mileage * 1.4 + 5000).toLocaleString(), Math.floor(item.mileage / 11) + 1) });
  }
  if (item.color) qs.push({ q: "What color is this unit?", ...three(item.color, item.color.toLowerCase().includes("black") ? "Pearl White" : "Jet Black", item.color.toLowerCase().includes("silver") ? "Deep Red" : "Silver Metallic", item.color.charCodeAt(0) + 2) });
  if (v) qs.push(...v.quiz);
  return qs;
}
