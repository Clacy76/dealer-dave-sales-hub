import { z } from 'zod';

/** Guided trade-in shot list. `required` shots need a photo or a skip reason before sharing. */
export const TRADE_SHOTS = [
  { id: 'front_34', label: 'Front 3/4', tip: 'Stand at the front corner, about 8 ft back. Whole car in frame, headlights and one side visible.', required: true },
  { id: 'rear_34', label: 'Rear 3/4', tip: 'Opposite rear corner, whole car in frame, taillights and other side visible.', required: true },
  { id: 'driver_side', label: 'Driver side', tip: 'Step back until the full side fits, camera at door-handle height.', required: true },
  { id: 'passenger_side', label: 'Passenger side', tip: 'Full side in frame, camera at door-handle height.', required: true },
  { id: 'front', label: 'Front', tip: 'Straight on, bumper to roof in frame.', required: true },
  { id: 'rear', label: 'Rear', tip: 'Straight on, bumper to roof; plate may be covered.', required: true },
  { id: 'tire_lf', label: 'Left front tire/wheel', tip: 'Fill the frame with the wheel; show the tread if you can.', required: true },
  { id: 'tire_rf', label: 'Right front tire/wheel', tip: 'Fill the frame with the wheel and tread.', required: true },
  { id: 'tire_lr', label: 'Left rear tire/wheel', tip: 'Fill the frame with the wheel and tread.', required: true },
  { id: 'tire_rr', label: 'Right rear tire/wheel', tip: 'Fill the frame with the wheel and tread.', required: true },
  { id: 'dashboard', label: 'Dashboard (ignition on)', tip: 'Turn the ignition on (engine can be off). Odometer and any warning lights must be readable.', required: true },
  { id: 'vin', label: 'VIN plate / door jamb', tip: 'Driver door jamb sticker or the plate at the base of the windshield. Hold steady, no glare.', required: true },
  { id: 'front_seats', label: 'Front seats', tip: 'From the open driver door or back seat, show both front seats.', required: true },
  { id: 'rear_seats', label: 'Rear seats', tip: 'Open a rear door and show the full back seat.', required: true },
  { id: 'cargo', label: 'Cargo area / trunk', tip: 'Open the trunk or hatch, show the whole space.', required: true },
  { id: 'engine', label: 'Engine bay', tip: 'Hood open, whole engine bay in frame. Engine off.', required: true },
  { id: 'damage', label: 'Dents, scratches & damage', tip: 'Close-up of each dent, scratch, chip or crack. Add as many as needed.', required: false },
  { id: 'other', label: 'Anything else', tip: 'Upgrades, aftermarket parts, extra keys or service records.', required: false },
] as const;
export type ShotId = (typeof TRADE_SHOTS)[number]['id'];
export const shotIds = TRADE_SHOTS.map(s => s.id) as [ShotId, ...ShotId[]];
export const MULTI_SHOTS: readonly ShotId[] = ['damage', 'other'];
export const MAX_PER_MULTI = 6;
export const MAX_TRADE_PHOTOS = 40;
export const SKIP_REASONS = ['Not safe or able to reach right now', 'Not applicable to my vehicle', 'Will show the dealer in person', 'Other'] as const;

export type TradePhoto = { id: string; shot: ShotId; image: string; takenAt: string };
export type TradeDraft = {
  id: string; createdAt: string; updatedAt: string;
  vehicle: { vin: string; year: string; make: string; model: string; trim: string; mileage: string; color: string };
  disclosures: { keys: '' | '1' | '2+' ; title: '' | 'in_hand' | 'lien' | 'lease' | 'unknown'; lender: string; payoff: string; accidents: '' | 'none' | 'yes' | 'unknown'; accidentDetail: string; warningLights: string; mechanical: string; modifications: string; smoked: '' | 'yes' | 'no' };
  photos: TradePhoto[]; skipped: Partial<Record<ShotId, string>>;
  notes: TradeConditionNotes | null;
  sharedWith: { dealershipId: string; name: string; at: string } | null;
};
export const emptyDraft = (id: string, now: string): TradeDraft => ({
  id, createdAt: now, updatedAt: now,
  vehicle: { vin: '', year: '', make: '', model: '', trim: '', mileage: '', color: '' },
  disclosures: { keys: '', title: '', lender: '', payoff: '', accidents: '', accidentDetail: '', warningLights: '', mechanical: '', modifications: '', smoked: '' },
  photos: [], skipped: {}, notes: null, sharedWith: null,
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
  if (v.vin && !VIN_RE.test(v.vin)) out.push('The VIN must be 17 characters (no I, O or Q).');
  const p = progress(d); if (p.done < p.total) out.push(`Photograph or skip (with a reason) ${p.total - p.done} more required shot${p.total - p.done === 1 ? '' : 's'}.`);
  if (!d.disclosures.title) out.push('Choose title / loan status.');
  if (!d.disclosures.accidents) out.push('Answer the accident history question.');
  if (!d.photos.length) out.push('Add at least one photo.');
  if (d.photos.length > MAX_TRADE_PHOTOS) out.push(`Use at most ${MAX_TRADE_PHOTOS} photos.`);
  return out;
}

export const TRADE_DISCLAIMER = 'This is not an offer or a trade-in value. Photos and AI notes describe only what is visible, and everything you report is self-reported. Final value requires the dealership to inspect and verify the vehicle, title and payoff in person.';
export const consentText = (dealer: string) => `I agree to share this trade-in packet (photos, vehicle details, my answers, AI condition notes and my contact details) with ${dealer} so its appraisal team can review my trade and contact me about it. I understand this is not an offer, the dealership must verify the vehicle in person, and I can ask the dealership to delete it.`;

/** Plain-text appraisal packet for user-directed sharing. */
export function packetText(d: TradeDraft): string {
  const v = d.vehicle, x = d.disclosures;
  const lines = [`TRADE-IN PACKET — ${[v.year, v.make, v.model, v.trim].filter(Boolean).join(' ')}`, `VIN: ${v.vin || 'not provided'} · Mileage (self-reported): ${v.mileage || '—'} · Color: ${v.color || '—'}`,
    `Keys: ${x.keys || '—'} · Title: ${x.title || '—'}${x.lender ? ` · Lender: ${x.lender}` : ''}${x.payoff ? ` · Payoff estimate (owner): ${x.payoff}` : ''}`,
    `Accidents (self-reported): ${x.accidents || '—'}${x.accidentDetail ? ` — ${x.accidentDetail}` : ''}`,
    x.warningLights && `Warning lights reported: ${x.warningLights}`, x.mechanical && `Known issues: ${x.mechanical}`, x.modifications && `Modifications: ${x.modifications}`, x.smoked && `Smoked in: ${x.smoked}`,
    `Photos: ${d.photos.length}. Skipped: ${Object.entries(d.skipped).filter(([, r]) => r).map(([s, r]) => `${s} (${r})`).join(', ') || 'none'}`,
    d.notes && `AI visible-condition notes: ${d.notes.summary}`, ...(d.notes?.visibleDamage.map(x2 => `- ${x2.shot}: ${x2.description}`) ?? []), '', TRADE_DISCLAIMER];
  return lines.filter(l => l !== false && l !== null && l !== undefined && l !== '' || l === '').join('\n');
}
