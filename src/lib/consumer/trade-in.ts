import { validateVin } from './vin';
import { z } from 'zod';

/**
 * Sequential walkaround. Ordered clockwise from the front-left corner (US driver side = left), then interior,
 * then engine and close-ups. `pos` is the photographer's spot on a top-down car diagram (0-100 grid, car occupies
 * x 35-65, y 15-85, front at top); `aim` is the camera direction in degrees (0 = toward the front of the car).
 */
export const TRADE_SHOTS = [
  { id: 'front_34', label: 'Front 3/4 (driver corner)', area: 'exterior', pos: [14, 6], aim: 135, required: true,
    angle: 'Stand off the driver-side front corner, about 8 ft back, camera at headlight height. Fit the whole car with a little space around it.',
    light: 'Sun behind you or open shade. Avoid shooting straight into the sun.', look: 'Overall shape, front bumper, hood and driver side in one view.', next: 'Walk to the center of the front bumper.' },
  { id: 'front', label: 'Front straight on', area: 'exterior', pos: [50, 2], aim: 180, required: true,
    angle: 'Straight in front, centered on the grille, about 6 ft back. Bumper to roof in frame.', light: 'Even light across the front; no headlight glare.', look: 'Grille, bumper, headlights, windshield chips.', next: 'Walk to the front passenger wheel.' },
  { id: 'tire_rf', label: 'Passenger front wheel/tire', area: 'wheel', pos: [80, 26], aim: 270, required: true,
    angle: 'Crouch (do not kneel under the car) about 3 ft away, wheel filling most of the frame, a little angled so the tread shows.', light: 'Daylight on the tread; use flash if the wheel well is dark.', look: 'Tread depth, uneven wear on one edge, curb rash, tire brand.', next: 'Step back to see the whole passenger side.' },
  { id: 'passenger_side', label: 'Passenger side / paint', area: 'exterior', pos: [92, 50], aim: 270, required: true,
    angle: 'Back up until the whole side fits, camera at door-handle height, square to the car.', light: 'Shoot at a slight angle if reflections hide the paint.', look: 'Dents, scratches, door dings, paint that looks a different shade between panels.', next: 'Walk toward the rear passenger wheel.' },
  { id: 'tire_rr', label: 'Passenger rear wheel/tire', area: 'wheel', pos: [80, 74], aim: 270, required: true,
    angle: 'Same as the front wheel: about 3 ft away, slightly angled to show tread.', light: 'Flash helps in a shaded wheel well.', look: 'Tread depth, inner/outer edge wear, wheel damage.', next: 'Walk to the passenger-side rear corner.' },
  { id: 'rear_34', label: 'Rear 3/4 (passenger corner)', area: 'exterior', pos: [86, 94], aim: 315, required: true,
    angle: 'Off the passenger-side rear corner, about 8 ft back. Whole car in frame.', light: 'Sun behind you if possible.', look: 'Rear bumper, taillights, quarter panel.', next: 'Walk to the center of the rear bumper.' },
  { id: 'rear', label: 'Rear straight on', area: 'exterior', pos: [50, 98], aim: 0, required: true,
    angle: 'Centered behind the car, about 6 ft back, bumper to roof. You may cover the plate.', light: 'Even light; avoid your own shadow on the trunk.', look: 'Bumper scuffs, trunk/hatch fit, taillight cracks.', next: 'Walk to the driver rear wheel.' },
  { id: 'tire_lr', label: 'Driver rear wheel/tire', area: 'wheel', pos: [20, 74], aim: 90, required: true,
    angle: 'About 3 ft away, slightly angled to show the tread.', light: 'Flash if the well is dark.', look: 'Tread depth, uneven wear, wheel damage.', next: 'Step back to see the whole driver side.' },
  { id: 'driver_side', label: 'Driver side / paint', area: 'exterior', pos: [8, 50], aim: 90, required: true,
    angle: 'Whole side in frame, camera at door-handle height, square to the car.', light: 'Change your angle slightly if glare hides the paint.', look: 'Dents, scratches, mismatched panel color, rocker panel rust.', next: 'Walk toward the driver front wheel.' },
  { id: 'tire_lf', label: 'Driver front wheel/tire', area: 'wheel', pos: [20, 26], aim: 90, required: true,
    angle: 'About 3 ft away, slightly angled to show the tread.', light: 'Flash if the well is dark.', look: 'Tread depth, uneven wear, curb rash.', next: 'Step back and look at the roof and glass.' },
  { id: 'roof_glass', label: 'Roof & glass', area: 'exterior', pos: [14, 40], aim: 110, required: true,
    angle: 'From the driver side, hold the phone up high at arm\'s length (stay on the ground — never climb on the car). Show the roof and windshield.', light: 'Tilt so the sky is not reflected across the glass.', look: 'Windshield chips/cracks, roof dents, sunroof seals.', next: 'Open the driver door for the cabin.' },
  { id: 'cabin_front', label: 'Front seats & dashboard', area: 'interior', pos: [28, 44], aim: 90, required: true,
    angle: 'From the open driver door, show both front seats, the dash and center console.', light: 'Open doors for light; turn on the dome light if dark.', look: 'Seat wear/tears, stains, dash cracks, missing trim.', next: 'Open a rear door.' },
  { id: 'rear_seats', label: 'Rear seats', area: 'interior', pos: [28, 62], aim: 90, required: true,
    angle: 'From the open rear door, show the whole back seat and floor.', light: 'Dome light on if needed.', look: 'Seat wear, stains, headliner sag.', next: 'Sit in the driver seat for the odometer.' },
  { id: 'odometer', label: 'Odometer & warning lights (ignition ON)', area: 'interior', pos: [44, 40], aim: 0, required: true,
    angle: 'Turn the ignition to ON (engine may stay off), wait for the start-up check to finish, then shoot the gauge cluster straight on.', light: 'Shade the screen with your hand to cut glare. Make sure numbers are sharp.', look: 'Mileage and any warning lights still lit after start-up.', next: 'Open the driver door and find the VIN label on the door jamb.' },
  { id: 'vin', label: 'VIN label', area: 'detail', pos: [26, 38], aim: 90, required: true,
    angle: 'Driver door jamb sticker, or the plate at the base of the windshield. Fill the frame, hold steady.', light: 'No flash glare on the sticker; all 17 characters readable.', look: 'All 17 VIN characters.', next: 'Walk to the back and open the trunk or hatch.' },
  { id: 'cargo', label: 'Cargo area / trunk', area: 'interior', pos: [50, 96], aim: 0, required: true,
    angle: 'Trunk or hatch fully open, the whole space in frame.', light: 'Daylight or trunk light.', look: 'Floor condition, spare tire area, water stains.', next: 'Go to the front. Turn the engine OFF before opening the hood.' },
  { id: 'engine', label: 'Engine bay (engine OFF)', area: 'detail', pos: [50, 4], aim: 180, required: true,
    angle: 'Engine OFF and cooled, hood fully open and held by its prop rod or struts. Shoot from in front of the bumper. Do not touch hot or moving parts.', light: 'Daylight; flash if shaded.', look: 'Visible leaks, corrosion on battery terminals, missing covers.', next: 'Walk around once more and look for damage worth a close-up.' },
  { id: 'closeups', label: 'Damage close-ups', area: 'detail', pos: [92, 30], aim: 270, required: true, multi: true,
    angle: 'About 1–2 ft from each area of rust, corrosion, leaks, dents, chips or paint damage. Take one wider shot and one close shot per area.', light: 'Shoot at a slight angle — dents show best in side light.', look: 'Rust bubbles, drips under the car, chipped or mismatched paint. If you see none, skip with "No visible damage".', next: 'Optional: underside photos from the ground.' },
  { id: 'underside', label: 'Underside (optional, ground only)', area: 'detail', pos: [8, 30], aim: 90, required: false, multi: true,
    angle: 'ONLY if you can see it while standing or crouching beside the car. Never crawl or reach under the vehicle, never lift it, and never touch the exhaust.', light: 'Phone flash helps.', look: 'Visible rust on rockers/frame edges or drips on the ground.', next: 'Review your walkaround.' },
  { id: 'followup', label: 'Requested close-ups', area: 'detail', pos: [50, 50], aim: 0, required: false, multi: true,
    angle: 'Close-ups that the photo check asked for. Fill the frame with the spot it named.', light: 'Side light shows dents and paint texture best.', look: 'The specific spot named in the request.', next: 'Review your walkaround.' },
  { id: 'other', label: 'Anything else', area: 'detail', pos: [50, 50], aim: 0, required: false, multi: true,
    angle: 'Upgrades, aftermarket parts, extra keys, service records.', light: 'Daylight.', look: 'Anything you want the appraiser to know about.', next: 'Review your walkaround.' },
] as const satisfies readonly { id: string; label: string; area: 'exterior' | 'wheel' | 'interior' | 'detail'; pos: readonly [number, number]; aim: number; required: boolean; multi?: boolean; angle: string; light: string; look: string; next: string }[];
/** Legacy shot ids from the first version so older device drafts still load and older packets still label. */
export const LEGACY_SHOT_LABELS: Record<string, string> = { dashboard: 'Dashboard (ignition on)', front_seats: 'Front seats', damage: 'Dents, scratches & damage' };
export const shotLabel = (id: string) => TRADE_SHOTS.find(s => s.id === id)?.label ?? LEGACY_SHOT_LABELS[id] ?? id;
export type ShotId = (typeof TRADE_SHOTS)[number]['id'];
export const shotIds = TRADE_SHOTS.map(s => s.id) as [ShotId, ...ShotId[]];
export const MULTI_SHOTS: readonly ShotId[] = TRADE_SHOTS.filter(s => 'multi' in s && s.multi).map(s => s.id);
/** The walkaround route: every step except the AI-requested follow-up queue, which appears only when requested. */
export const ROUTE: readonly ShotId[] = TRADE_SHOTS.filter(s => s.id !== 'followup').map(s => s.id);
export const MAX_PER_MULTI = 6;
export const MAX_TRADE_PHOTOS = 40;
export const SKIP_REASONS = ['No visible damage', 'Not safe or able to reach right now', 'Not applicable to my vehicle', 'Will show the dealer in person', 'Other'] as const;

export type PhotoQuality = { ok: boolean; issues: string[]; sharpness: number; brightness: number; width: number; height: number };
export type ShotCheck = { usable: boolean; issue: string | null; concerns: { kind: ConcernKind; where: string; confidence: 'low' | 'medium' | 'high' }[]; followUp: string | null };
export type TradePhoto = { id: string; shot: ShotId; image: string; takenAt: string; quality?: PhotoQuality; keptDespite?: string[] | undefined; check?: ShotCheck | null | undefined };
export type FollowUp = { id: string; fromPhoto: string; shot: ShotId; kind: ConcernKind; where: string; prompt: string; status: 'open' | 'done' | 'dismissed'; dismissReason?: string | undefined };
export type TradeDraft = {
  id: string; createdAt: string; updatedAt: string;
  vehicle: { vin: string; year: string; make: string; model: string; trim: string; mileage: string; color: string; body: string; engine: string; vinSource: '' | 'barcode' | 'ocr' | 'voice' | 'manual' | 'none'; vinDecoded: '' | 'nhtsa' };
  disclosures: { keys: '' | '1' | '2+' ; title: '' | 'in_hand' | 'lien' | 'lease' | 'unknown'; lender: string; payoff: string; accidents: '' | 'none' | 'yes' | 'unknown'; accidentDetail: string; warningLights: string; mechanical: string; modifications: string; smoked: '' | 'yes' | 'no' };
  photos: TradePhoto[]; skipped: Partial<Record<ShotId, string>>;
  followUps?: FollowUp[] | undefined; extraNotes?: string | undefined;
  notes: TradeConditionNotes | null;
  sharedWith: { dealershipId: string; name: string; at: string } | null;
};
export const emptyDraft = (id: string, now: string): TradeDraft => ({
  id, createdAt: now, updatedAt: now,
  vehicle: { vin: '', year: '', make: '', model: '', trim: '', mileage: '', color: '', body: '', engine: '', vinSource: '', vinDecoded: '' },
  disclosures: { keys: '', title: '', lender: '', payoff: '', accidents: '', accidentDetail: '', warningLights: '', mechanical: '', modifications: '', smoked: '' },
  photos: [], skipped: {}, followUps: [], extraNotes: '', notes: null, sharedWith: null,
});

export const conditionSchema = z.object({
  summary: z.string().max(1500),
  observations: z.array(z.object({ shot: z.enum(shotIds), note: z.string().max(400), visibility: z.enum(['clear', 'partial', 'not_visible']) })).max(60),
  visibleDamage: z.array(z.object({ shot: z.enum(shotIds), description: z.string().max(300), photoIndex: z.number().int().nullable() })).max(40),
  odometerReading: z.string().max(20).nullable(),
  warningLightsVisible: z.array(z.string().max(80)).max(12),
  limitations: z.array(z.string().max(300)).max(12),
});
export type TradeConditionNotes = z.infer<typeof conditionSchema>;

export function parseConditionNotes(text: string, photoCount: number): TradeConditionNotes {
  const m = text.match(/\{[\s\S]*\}/); if (!m) throw new Error('No JSON');
  const n = conditionSchema.parse(JSON.parse(m[0]));
  return { ...n, visibleDamage: n.visibleDamage.map(d => ({ ...d, photoIndex: d.photoIndex !== null && d.photoIndex >= 0 && d.photoIndex < photoCount ? d.photoIndex : null })) };
}

/** Progress counts required shots that are photographed or skipped with a reason. */
export function progress(d: Pick<TradeDraft, 'photos' | 'skipped'>) {
  const req = TRADE_SHOTS.filter(s => s.required);
  const done = req.filter(s => d.photos.some(p => p.shot === s.id) || (d.skipped[s.id]?.trim().length ?? 0) > 0).length;
  return { done, total: req.length, pct: Math.round((done / req.length) * 100) };
}

export const CONCERN_KINDS = ['possible_rust', 'possible_dent', 'possible_paint_mismatch', 'possible_uneven_tire_wear', 'possible_leak', 'possible_glass_damage', 'possible_scratch'] as const;
export type ConcernKind = (typeof CONCERN_KINDS)[number];
export const CONCERN_LABEL: Record<ConcernKind, string> = { possible_rust: 'possible rust', possible_dent: 'possible dent', possible_paint_mismatch: 'possible paint color mismatch', possible_uneven_tire_wear: 'possible uneven tire wear', possible_leak: 'possible fluid leak', possible_glass_damage: 'possible glass chip or crack', possible_scratch: 'possible scratch or chip' };
export const shotCheckSchema = z.object({ usable: z.boolean(), issue: z.string().max(200).nullable(),
  concerns: z.array(z.object({ kind: z.enum(CONCERN_KINDS), where: z.string().max(120), confidence: z.enum(['low', 'medium', 'high']) })).max(4), followUp: z.string().max(240).nullable() });
export function parseShotCheck(text: string): ShotCheck {
  const m = text.match(/\{[\s\S]*\}/); if (!m) throw new Error('No JSON');
  const c = shotCheckSchema.parse(JSON.parse(m[0]));
  // Low-confidence guesses are not raised as follow-ups to avoid false alarms.
  return { ...c, concerns: c.concerns.filter(x => x.confidence !== 'low') };
}
/** Follow-up close-up requests from a photo check (deduped by photo + kind). */
export function followUpsFor(photo: TradePhoto, existing: FollowUp[]): FollowUp[] {
  if (!photo.check?.usable) return [];
  return photo.check.concerns.filter(c => !existing.some(f => f.fromPhoto === photo.id && f.kind === c.kind)).map(c => ({
    id: `${photo.id}:${c.kind}`, fromPhoto: photo.id, shot: photo.shot, kind: c.kind, where: c.where, status: 'open' as const,
    prompt: `The ${shotLabel(photo.shot).toLowerCase()} photo may show ${CONCERN_LABEL[c.kind]} (${c.where}). This is not confirmed. Please take a close-up from 1–2 ft so the appraiser can judge it.`,
  }));
}

/** Image-quality thresholds for the on-device check (Laplacian variance on a 256px grayscale copy, mean luminance 0-255). */
export const QUALITY = { minSharpness: 60, minBrightness: 45, maxBrightness: 235, minSide: 480 } as const;
export function judgeQuality(m: { sharpness: number; brightness: number; width: number; height: number }): PhotoQuality {
  const issues: string[] = [];
  if (Math.min(m.width, m.height) < QUALITY.minSide) issues.push('Too small — use the camera, not a screenshot or thumbnail.');
  if (m.sharpness < QUALITY.minSharpness) issues.push('Looks blurry — hold the phone steady and tap to focus.');
  if (m.brightness < QUALITY.minBrightness) issues.push('Too dark — move to better light or turn on the flash.');
  if (m.brightness > QUALITY.maxBrightness) issues.push('Washed out — avoid shooting into the sun or a bright reflection.');
  return { ok: issues.length === 0, issues, ...m };
}
/** Laplacian variance (sharpness) and mean brightness from grayscale pixels. */
export function measureGray(gray: ArrayLike<number>, w: number, h: number) {
  let sum = 0; for (let i = 0; i < gray.length; i++) sum += gray[i]!;
  let n = 0, mean = 0, m2 = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; const l = 4 * gray[i]! - gray[i - 1]! - gray[i + 1]! - gray[i - w]! - gray[i + w]!;
    n++; const d = l - mean; mean += d / n; m2 += d * (l - mean);
  }
  return { sharpness: n ? m2 / n : 0, brightness: gray.length ? sum / gray.length : 0 };
}

/** Missing-photo checklist: required route steps with neither a photo nor a skip reason, plus open follow-ups. */
export function missingChecklist(d: Pick<TradeDraft, 'photos' | 'skipped' | 'followUps'>) {
  const missing = TRADE_SHOTS.filter(s => s.required && !d.photos.some(p => p.shot === s.id) && !(d.skipped[s.id]?.trim()));
  const flagged = d.photos.filter(p => p.keptDespite?.length);
  const open = (d.followUps ?? []).filter(f => f.status === 'open');
  return { missing, flagged, open };
}

export const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/;
/** Pull a VIN-shaped token out of OCR text (I/O/Q are not valid VIN letters; common misreads corrected). */
export function extractVin(text: string): string | null {
  const tokens = text.toUpperCase().replace(/[^A-Z0-9\s]/g, ' ').split(/\s+/);
  for (const t of tokens) { const fixed = t.replace(/O/g, '0').replace(/[IL]/g, '1').replace(/Q/g, '0'); if (VIN_RE.test(fixed)) return fixed; }
  const joined = text.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/O/g, '0').replace(/I/g, '1').replace(/Q/g, '0');
  const m = joined.match(/[A-HJ-NPR-Z0-9]{17}/); return m ? m[0] : null;
}

/** Blocking problems before the packet can be shared with a dealer. */
export function readinessIssues(d: TradeDraft): string[] {
  const out: string[] = []; const v = d.vehicle;
  if (!v.year || !v.make || !v.model) out.push('Add year, make and model.');
  if (!v.mileage) out.push('Add the current mileage.');
  if (v.vin) { const vv = validateVin(v.vin); if (!vv.ok) out.push(vv.error ?? 'Check the VIN.'); }
  const open = (d.followUps ?? []).filter(f => f.status === 'open').length; if (open) out.push(`Take or dismiss (with a reason) ${open} requested close-up${open === 1 ? '' : 's'}.`);
  const p = progress(d); if (p.done < p.total) out.push(`Photograph or skip (with a reason) ${p.total - p.done} more required shot${p.total - p.done === 1 ? '' : 's'}.`);
  if (!d.disclosures.title) out.push('Choose title / loan status.');
  if (!d.disclosures.accidents) out.push('Answer the accident history question.');
  if (!d.photos.length) out.push('Add at least one photo.');
  if (d.photos.length > MAX_TRADE_PHOTOS) out.push(`Use at most ${MAX_TRADE_PHOTOS} photos.`);
  return out;
}

export const TRADE_DISCLAIMER = 'This is not an offer or a trade-in value. Photos and AI notes describe only what is visible, and everything you report is self-reported. Final value requires the dealership to inspect and verify the vehicle, title and payoff in person.';
export const consentText = (dealer: string) => `I agree to share this trade-in packet (photos, vehicle details, my answers, AI condition notes and my contact details) with ${dealer} so its appraisal team can review my trade and contact me about it. I understand this is not an offer, the dealership must verify the vehicle in person, and I can ask the dealership to delete it.`;

export const staffConsentText = (dealer: string, staff: string) => `Captured by ${staff} at ${dealer}. The customer named in this packet told me they agree to ${dealer} storing these trade-in photos, vehicle details, their answers, AI condition notes and their contact details for appraisal of their trade, and understands this is not an offer and the vehicle must be verified in person.`;

const LEGACY_MAP: Record<string, ShotId> = { dashboard: 'odometer', front_seats: 'cabin_front', damage: 'closeups' };
/** Upgrade drafts saved by the first version (old shot ids, no follow-up queue). */
export function migrateDraft(d: TradeDraft): TradeDraft {
  const fix = (id: string) => (LEGACY_MAP[id] ?? id) as ShotId;
  const skipped: TradeDraft['skipped'] = {}; for (const [k, v] of Object.entries(d.skipped)) skipped[fix(k)] = v;
  return { ...d, vehicle: { ...emptyDraft('', '').vehicle, ...d.vehicle }, photos: d.photos.map(p => ({ ...p, shot: fix(p.shot) })).filter(p => shotIds.includes(p.shot)), skipped, followUps: d.followUps ?? [], extraNotes: d.extraNotes ?? '' };
}

/** Plain-text appraisal packet for user-directed sharing. */
export function packetText(d: TradeDraft): string {
  const v = d.vehicle, x = d.disclosures;
  const lines = [`TRADE-IN PACKET — ${[v.year, v.make, v.model, v.trim].filter(Boolean).join(' ')}`, `VIN: ${v.vin || 'not provided'}${v.vinSource ? ` (${v.vinSource === 'barcode' ? 'scanned barcode, owner-confirmed' : v.vinSource === 'ocr' ? 'read from plate photo, owner-confirmed' : v.vinSource === 'voice' ? 'spoken, read back and confirmed' : v.vinSource === 'manual' ? 'typed' : 'no VIN'})` : ''} · ${[v.body, v.engine].filter(Boolean).join(' · ') || ''} · Mileage (self-reported): ${v.mileage || '—'} · Color: ${v.color || '—'}`,
    `Keys: ${x.keys || '—'} · Title: ${x.title || '—'}${x.lender ? ` · Lender: ${x.lender}` : ''}${x.payoff ? ` · Payoff estimate (owner): ${x.payoff}` : ''}`,
    `Accidents (self-reported): ${x.accidents || '—'}${x.accidentDetail ? ` — ${x.accidentDetail}` : ''}`,
    x.warningLights && `Warning lights reported: ${x.warningLights}`, x.mechanical && `Known issues: ${x.mechanical}`, x.modifications && `Modifications: ${x.modifications}`, x.smoked && `Smoked in: ${x.smoked}`,
    `Photos: ${d.photos.length}. Skipped: ${Object.entries(d.skipped).filter(([, r]) => r).map(([s, r]) => `${shotLabel(s)} (${r})`).join(', ') || 'none'}`,
    d.notes && `AI visible-condition notes: ${d.notes.summary}`, ...(d.notes?.visibleDamage.map(x2 => `- ${shotLabel(x2.shot)}: ${x2.description}`) ?? []), d.extraNotes ? `Notes: ${d.extraNotes}` : '', '', TRADE_DISCLAIMER];
  return lines.filter((l): l is string => typeof l === 'string').join('\n');
}
