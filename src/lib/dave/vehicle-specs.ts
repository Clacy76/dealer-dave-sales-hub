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
    source: "NHTSA vPIC VIN decode (factory build data; 'Optional' means available on the model, not confirmed on this car)",
    verified,
    unknown: ["torque", "MPG/electric range", "cargo volume", "towing capacity", "warranty remaining", "installed packages not listed by the dealer", "airbag count"],
  };
}
