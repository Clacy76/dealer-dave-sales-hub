import type { Specifications } from '@/lib/vehicles/specifications';
import type { DealerFields } from '@/lib/inspections/auction';
import { z } from 'zod';

/** Guided photo checklist for a shopper's visual walk-around. */
export const CHECKLIST = [
  { id: 'body', label: 'Body & paint', hint: 'Each side, front and rear in daylight' },
  { id: 'tires', label: 'Tires & wheels', hint: 'Tread close-up and sidewall of each tire' },
  { id: 'interior', label: 'Interior', hint: 'Seats, headliner, carpet and controls' },
  { id: 'dashboard', label: 'Dashboard', hint: 'Engine running: warning lights and odometer' },
  { id: 'engine', label: 'Engine bay', hint: 'Hood open, engine cold, wide shot' },
  { id: 'undercarriage', label: 'Undercarriage', hint: 'Only if safe; look for leaks or rust' },
] as const;
export type AreaId = (typeof CHECKLIST)[number]['id'];
export const areaIds = CHECKLIST.map(c => c.id) as [AreaId, ...AreaId[]];
export const MAX_PHOTOS = 8;
export const MAX_IMAGE_CHARS = 900_000;

export const findingSchema = z.object({
  area: z.enum(areaIds),
  title: z.string().min(1).max(160),
  detail: z.string().max(800),
  severity: z.enum(['info', 'minor', 'moderate', 'significant']),
  confidence: z.enum(['low', 'medium', 'high']),
  photoIndex: z.number().int().min(0).max(MAX_PHOTOS - 1).nullable(),
});
export const assessmentSchema = z.object({
  summary: z.string().max(1500),
  areas: z.array(z.object({ area: z.enum(areaIds), condition: z.enum(['looks_good', 'some_concerns', 'notable_concerns', 'not_assessable']), note: z.string().max(400) })).max(6),
  findings: z.array(findingSchema).max(40),
  mechanicChecks: z.array(z.string().max(300)).max(20),
  limitations: z.array(z.string().max(300)).max(20),
});
export type Assessment = z.infer<typeof assessmentSchema>;
export type Finding = z.infer<typeof findingSchema>;

export type InspectionPhoto = { id: string; area: AreaId; image: string; name: string };
export type Inspection = {
  id: string; createdAt: string; vehicle: { vin: string; year: string; make: string; model: string; trim: string; mileage: string; body?: string | undefined; engine?: string | undefined; vinSource?: 'barcode' | 'ocr' | 'voice' | 'manual' | 'none' | undefined; vinDecoded?: boolean | undefined; specifications?: Specifications | undefined };
  photos: InspectionPhoto[]; assessment: Assessment | null; assessedAt: string | null;
  dealer?: DealerFields | undefined;
};

export const DISCLAIMER = 'Visual-only AI review of your photos. It is not a mechanical inspection, cannot see hidden or internal problems, and can be wrong. Have an independent licensed mechanic inspect any vehicle before you buy.';
export const ESTIMATE_NOTICE = 'Repair cost estimates are not shown: no reliable parts-and-labor pricing source is connected. Ask a local shop for a written quote.';

/** Parse model text; drop findings that reference photos that were not sent; never invent. */
export function parseAssessment(raw: string, photoCount: number): Assessment {
  const json = JSON.parse(raw.replace(/^```(?:json)?\s*/, '').replace(/\s*```\s*$/, ''));
  const a = assessmentSchema.parse(json);
  return { ...a, findings: a.findings.filter(f => f.photoIndex === null || f.photoIndex < photoCount) };
}

export const vehicleLabel = (v: Inspection['vehicle']) => [v.year, v.make, v.model, v.trim].filter(Boolean).join(' ') || v.vin || 'Unnamed vehicle';
const rank = { info: 0, minor: 1, moderate: 2, significant: 3 } as const;
export function sortFindings(f: Finding[]) { return [...f].sort((a, b) => rank[b.severity] - rank[a.severity]); }
export function severityCounts(a: Assessment | null) {
  const c = { info: 0, minor: 0, moderate: 0, significant: 0 };
  a?.findings.forEach(f => { c[f.severity]++; });
  return c;
}
export const missingAreas = (photos: InspectionPhoto[]) => CHECKLIST.filter(c => !photos.some(p => p.area === c.id)).map(c => c.id);

export function reportText(i: Inspection) {
  const a = i.assessment;
  const lines = [`DealerIQ visual inspection — ${vehicleLabel(i.vehicle)}`, i.vehicle.vin && `VIN: ${i.vehicle.vin}`, i.vehicle.mileage && `Mileage (shopper-entered): ${i.vehicle.mileage}`, `Photos: ${i.photos.length}`, ''];
  if (!a) lines.push('Not yet analyzed.');
  else {
    lines.push(a.summary, '');
    sortFindings(a.findings).forEach(f => lines.push(`• [${f.severity}, ${f.confidence} confidence] ${f.title} — ${f.detail}`));
    if (a.mechanicChecks.length) lines.push('', 'Ask a mechanic to check:', ...a.mechanicChecks.map(m => `• ${m}`));
    if (a.limitations.length) lines.push('', 'Limitations:', ...a.limitations.map(m => `• ${m}`));
  }
  lines.push('', ESTIMATE_NOTICE, DISCLAIMER);
  return lines.filter((l): l is string => typeof l === 'string').join('\n');
}
