import { specificationsFromVpic, type Specifications } from '@/lib/vehicles/specifications';
/** VIN normalization, validation and NHTSA vPIC result parsing. Pure; shared by trade-in walkaround and Vehicle IQ inspection. */
export const VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{17}$/;
const TRANSLIT: Record<string, number> = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9 };
const WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];

/** Upper-case, strip spaces/dashes and a "VIN" label. Door-jamb Code 39 barcodes often prefix the VIN with "I" (import) — drop it when that leaves exactly 17. */
export function normalizeVin(raw: string): string {
  let v = raw.toUpperCase().replace(/^\s*VIN[:#\s]*/, '').replace(/[^A-Z0-9]/g, '');
  if (v.length === 18 && (v[0] === 'I' || v[0] === 'X')) v = v.slice(1);
  return v;
}

export function computeCheckDigit(vin: string): string {
  let sum = 0;
  for (let i = 0; i < 17; i++) { const c = vin[i]!; const n = /\d/.test(c) ? Number(c) : TRANSLIT[c] ?? 0; sum += n * WEIGHTS[i]!; }
  const r = sum % 11; return r === 10 ? 'X' : String(r);
}

/** North American VINs (WMI starting 1-5) must pass the position-9 check digit; elsewhere it is not mandatory. */
export function checkDigitApplies(vin: string) { return /^[1-5]/.test(vin); }

export type VinValidation = { vin: string; ok: boolean; error: string | null; checkDigit: 'valid' | 'invalid' | 'not_applicable' };
export function validateVin(raw: string): VinValidation {
  const vin = normalizeVin(raw);
  if (vin.length !== 17) return { vin, ok: false, error: `A VIN has 17 characters — this has ${vin.length}.`, checkDigit: 'not_applicable' };
  if (/[IOQ]/.test(vin)) return { vin, ok: false, error: 'VINs never contain the letters I, O or Q. Check for 1 or 0 instead.', checkDigit: 'not_applicable' };
  if (!VIN_PATTERN.test(vin)) return { vin, ok: false, error: 'That VIN has characters that are not allowed.', checkDigit: 'not_applicable' };
  if (checkDigitApplies(vin)) {
    const ok = computeCheckDigit(vin) === vin[8];
    return { vin, ok, error: ok ? null : 'The VIN check digit does not match — one character is probably misread. Compare each character with the label.', checkDigit: ok ? 'valid' : 'invalid' };
  }
  return { vin, ok: true, error: null, checkDigit: 'not_applicable' };
}

const CODE39_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%';

/** Some door-label Code 39 barcodes append a Modulo-43 checksum to the 17-character VIN. */
function vinWithoutCode39Checksum(raw: string): string | null {
  const normalized = normalizeVin(raw);
  const candidates = normalized.length === 19 && (normalized[0] === 'I' || normalized[0] === 'X') ? [normalized.slice(1)] : [normalized];
  for (const candidate of candidates) {
    if (candidate.length !== 18) continue;
    const vin = candidate.slice(0, 17);
    const checksum = [...vin].reduce((sum, character) => sum + CODE39_ALPHABET.indexOf(character), 0) % 43;
    if (CODE39_ALPHABET[checksum] !== candidate[17]) continue;
    const valid = validateVin(vin); if (valid.ok) return valid.vin;
  }
  return null;
}

/** Pull a VIN out of scanned barcode text (may contain extra fields or a Code 39 checksum). Returns the first candidate that validates. */
export function vinFromScan(text: string): string | null {
  const direct = validateVin(text); if (direct.ok) return direct.vin;
  const checksummed = vinWithoutCode39Checksum(text); if (checksummed) return checksummed;
  for (const t of text.toUpperCase().split(/[^A-Z0-9]+/)) {
    const v = validateVin(t); if (v.ok) return v.vin;
    const withChecksum = vinWithoutCode39Checksum(t); if (withChecksum) return withChecksum;
  }
  return null;
}

export type DecodedVehicle = { vin: string; year: string; make: string; model: string; trim: string; body: string; engine: string; complete: boolean; warnings: string[]; specifications?: Specifications | undefined };
const titleCase = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase());

/**
 * Map vPIC DecodeVinValues to vehicle fields. A field is filled only when vPIC returned it; trim is never
 * guessed. When vPIC reports errors other than "0" (clean) the year/make/model are still shown but flagged.
 */
export function parseVpic(row: Record<string, string | null | undefined>, vin: string): DecodedVehicle {
  const g = (k: string) => (row[k] ?? '').toString().trim();
  const codes = g('ErrorCode').split(',').map(s => s.trim()).filter(Boolean);
  const clean = codes.length === 0 || codes.every(c => c === '0');
  const year = /^(19|20)\d{2}$/.test(g('ModelYear')) ? g('ModelYear') : '';
  const make = g('Make') ? titleCase(g('Make')) : '';
  const disp = g('DisplacementL') ? `${Number(g('DisplacementL')).toFixed(1)}L` : '';
  const cyl = g('EngineCylinders') ? `${g('EngineCylinders')}-cyl` : '';
  const engine = [disp, cyl, g('FuelTypePrimary') && g('FuelTypePrimary') !== 'Gasoline' ? g('FuelTypePrimary') : ''].filter(Boolean).join(' ');
  const warnings: string[] = [];
  if (!clean) warnings.push(g('ErrorText') || 'NHTSA reported this VIN decode as incomplete.');
  if (!g('Trim')) warnings.push('Trim was not provided by NHTSA — enter it only if you know it.');
  return { vin, year, make, model: g('Model'), trim: g('Trim'), body: g('BodyClass'), engine, complete: clean && !!(year && make && g('Model')), warnings, specifications: specificationsFromVpic(row, vin) };
}

const SPOKEN: Record<string, string> = { zero: '0', oh: '0', o: '0', one: '1', won: '1', two: '2', to: '2', too: '2', three: '3', four: '4', for: '4', five: '5', six: '6', seven: '7', eight: '8', ate: '8', nine: '9',
  alpha: 'A', alfa: 'A', bravo: 'B', charlie: 'C', delta: 'D', echo: 'E', foxtrot: 'F', golf: 'G', hotel: 'H', juliet: 'J', juliett: 'J', kilo: 'K', lima: 'L', mike: 'M', november: 'N', papa: 'P', romeo: 'R', sierra: 'S', tango: 'T', uniform: 'U', victor: 'V', whiskey: 'W', xray: 'X', yankee: 'Y', zulu: 'Z',
  bee: 'B', be: 'B', see: 'C', sea: 'C', dee: 'D', gee: 'G', jay: 'J', kay: 'K', el: 'L', em: 'M', en: 'N', pee: 'P', are: 'R', ar: 'R', es: 'S', tee: 'T', you: 'U', vee: 'V', ex: 'X', why: 'Y', zee: 'Z', zed: 'Z' };
/**
 * Turn dictated speech ("one H G charlie mike eight two…", "double five") into VIN characters. Output is only a
 * candidate: spoken VINs are error-prone, so callers must read it back and require explicit confirmation.
 */
export function spokenToVin(text: string): string {
  const words = text.toLowerCase().replace(/x-ray/g, 'xray').replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  let out = '';
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    if ((w === 'double' || w === 'triple') && words[i + 1]) { const c = SPOKEN[words[i + 1]!] ?? (words[i + 1]!.length === 1 ? words[i + 1]!.toUpperCase() : ''); out += c.repeat(w === 'double' ? 2 : 3); i++; continue; }
    if (SPOKEN[w]) out += SPOKEN[w]; else if (/^[a-z0-9]+$/.test(w) && w.length <= 17) out += w.toUpperCase();
  }
  return normalizeVin(out);
}
/** Readback in groups (WMI · descriptor · check · year/plant · serial) so people can compare with the label. */
export const vinGroups = (vin: string) => [vin.slice(0, 3), vin.slice(3, 8), vin.slice(8, 9), vin.slice(9, 11), vin.slice(11)].filter(Boolean);
