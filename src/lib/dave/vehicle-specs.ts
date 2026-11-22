/** Pure: turn an NHTSA vPIC decode into a verified spec sheet. Only fields NHTSA returned are kept; nothing is estimated. */
export type SpecSheet = { source: string; verified: Record<string, string>; unknown: string[] };

const FIELDS: Record<string, string> = {
  EngineHP: "horsepower (NHTSA, engine HP for this VIN)",
  EngineCylinders: "cylinders", DisplacementL: "displacement liters", EngineConfiguration: "engine layout",
  EngineModel: "engine code", OtherEngineInfo: "engine notes", ElectrificationLevel: "electrification",
  FuelTypePrimary: "primary fuel", FuelTypeSecondary: "secondary fuel", DriveType: "drivetrain",
  TransmissionStyle: "transmission", TransmissionSpeeds: "transmission speeds", BodyClass: "body",
  Doors: "doors", Seats: "seats", SeatRows: "seat rows", CurbWeightLB: "curb weight lb", GVWR: "GVWR class",
  WheelBaseShort: "wheelbase inches", WheelSizeFront: "front wheel inches", Trim: "decoded trim",
  AirBagLocFront: "front airbags", AirBagLocSide: "side airbags", AirBagLocCurtain: "curtain airbags",
  AirBagLocKnee: "knee airbags", OtherRestraintSystemInfo: "restraint notes", ABS: "ABS", ESC: "stability control",
  TractionControl: "traction control", ForwardCollisionWarning: "forward collision warning",
  PedestrianAutomaticEmergencyBraking: "pedestrian emergency braking", BlindSpotMon: "blind spot monitor",
  LaneDepartureWarning: "lane departure warning", LaneKeepSystem: "lane keeping", LaneCenteringAssistance: "lane centering",
  AdaptiveCruiseControl: "adaptive cruise", ParkAssist: "park assist", RearVisibilitySystem: "backup camera",
  KeylessIgnition: "keyless ignition", Note: "manufacturer equipment note", PlantCountry: "assembled in",
};
const SKIP = new Set(["", "0", "Not Applicable", "null"]);

export function parseVpic(row: Record<string, unknown>): SpecSheet {
  const verified: Record<string, string> = {};
  for (const [k, label] of Object.entries(FIELDS)) {
    const v = String(row[k] ?? "").trim();
    if (!SKIP.has(v)) verified[label] = v.length > 200 ? v.slice(0, 200) : v;
  }
  return {
    source: "NHTSA vPIC manufacturer-reported VIN decode (not an OEM build sheet; 'Optional' means available, not confirmed installed)",
    verified,
    unknown: ["torque", "MPG/electric range", "cargo volume", "towing capacity", "warranty remaining", "installed packages not listed by the dealer", "airbag count"],
  };
}

/** A model-year spec found on the web; kept only if its value appears verbatim in the quoted source text. */
export type WebFact = { field: string; value: string; quote: string; source_url: string };

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
/** Pure: drop any web fact whose quote isn't in the fetched page or whose value isn't in its quote. */
export function verifyWebFacts(facts: WebFact[], pages: { url: string; text: string }[]): WebFact[] {
  return facts.filter((f) => {
    const page = pages.find((p) => p.url === f.source_url);
    if (!page || !f.quote || !f.value) return false;
    const q = norm(f.quote);
    if (q.length < 8 || !norm(page.text).includes(q)) return false;
    const digits = f.value.match(/\d+(\.\d+)?/g) ?? [];
    return digits.length > 0 ? digits.every((d) => q.includes(d)) : q.includes(norm(f.value));
  }).slice(0, 25);
}

export type InventoryOption = { title: string; body: string | null; seats: number | null; rows: number | null; link: string };
/** Pure: same-dealer vehicles that seat more people / have a third row than the scanned car, verified seats only. */
const SMALL_BODIES = new Set(["sedan", "coupe", "hatchback", "convertible"]);
/** Pure: which inventory rows could be roomier. Small bodies seat at most 5 and have no third row, so they are skipped only when the
 * current car already seats 5+ (or seats are unknown, where a 3rd row is required). For a 2–4 seat car (e.g. BMW M2) they stay in. */
export function alternativeCandidates<T extends { body_style: string | null }>(rows: T[], currentSeats: number | null): T[] {
  if (currentSeats != null && currentSeats < 5) return rows;
  return rows.filter((r) => !SMALL_BODIES.has((r.body_style ?? "").trim().toLowerCase()));
}

/** Truthful scope note for the prompt: an empty or short list never proves the dealer has none. */
export function alternativesScope(considered: number, decodable: number, limit: number) {
  return { considered, withVerifiedSeats: decodable, complete: considered <= limit, note: "Top matches by verified seats only; an empty list never means the dealership has none — use SHOPPING/STORE for availability." };
}

export function roomierAlternatives(currentSeats: number | null, options: InventoryOption[], max = 3): InventoryOption[] {
  return options
    .filter((o) => o.seats != null && (currentSeats == null ? (o.rows ?? 0) >= 3 : o.seats > currentSeats))
    .sort((a, b) => (b.seats ?? 0) - (a.seats ?? 0))
    .slice(0, max);
}

/** Pure: do the stated riders fit the verified seat count? Driver counts as one seat. */
export function seatFit(seats: number, riders: { drivers?: number; adults?: number; kids?: number }) {
  const needed = (riders.drivers ?? 1) + (riders.adults ?? 0) + (riders.kids ?? 0);
  return { needed, seats, fits: needed <= seats, spare: seats - needed };
}
