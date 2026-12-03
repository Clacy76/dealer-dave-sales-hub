import { createServerFn } from '@tanstack/react-start';
import { setResponseHeader } from '@tanstack/react-start/server';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { hiLineContactSchema } from '@/lib/consumer/hiline-intake';
import { requireVerifiedShopper } from '@/lib/consumer/qr-entry.server';

const tokenSchema = z.string().regex(/^[a-z0-9]{8,32}$/);
type CardShopper = { ready: true; name: string; phone: string };

export const cardShopperStatus = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ token: tokenSchema }).parse(d))
  .handler(async ({ data, context }) => {
    setResponseHeader('Cache-Control', 'no-store');
    await requireVerifiedShopper(context.supabase);
    const result = await context.supabase.rpc('business_card_shopper_status', { _token: data.token });
    if (result.error) throw new Error('Could not restore your verified card chat. Please retry.');
    return result.data as CardShopper | null;
  });

export const cardShopperStart = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ token: tokenSchema, contact: hiLineContactSchema }).parse(d))
  .handler(async ({ data, context }) => {
    setResponseHeader('Cache-Control', 'no-store');
    await requireVerifiedShopper(context.supabase);
    const result = await context.supabase.rpc('business_card_shopper_start', {
      _token: data.token,
      _name: data.contact.name,
      _phone: data.contact.phone,
      _consent: data.contact.consent,
    });
    if (result.error) throw new Error(result.error.message);
    return result.data as CardShopper;
  });
