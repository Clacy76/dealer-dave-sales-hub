import { z } from 'zod';
import { HILINE_EMBED_SIGN } from '@/lib/dave/website-embed';
import type { QrEntry } from './qr-entry';

export const isHiLineWebsite = (entry: QrEntry) => entry.kind === 'sign' && entry.token === HILINE_EMBED_SIGN && entry.source === 'website';
export function contactPhone(value: string) {
  if (!/^[+()\d\s.-]+$/.test(value)) throw new Error('Enter a valid contact phone number');
  const digits = value.replace(/\D/g, '');
  const normalized = digits.length === 10 ? `+1${digits}` : `+${digits}`;
  if (!/^\+[1-9]\d{9,14}$/.test(normalized) || /^(\d)\1+$/.test(digits)) throw new Error('Enter a valid contact phone number');
  return normalized;
}
export const hiLineContactSchema = z.object({
  name: z.string().trim().min(1).max(80),
  phone: z.string().max(40).transform(contactPhone),
  consent: z.literal(true),
});
export type HiLineContact = z.infer<typeof hiLineContactSchema>;