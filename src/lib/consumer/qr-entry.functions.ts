import { createServerFn } from '@tanstack/react-start';
import { setResponseHeader } from '@tanstack/react-start/server';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { z } from 'zod';
import { bindingRpc, requireVerifiedShopper } from './qr-entry.server';
import { entryReady } from './qr-entry';
import { HILINE_EMBED_SIGN } from '@/lib/dave/website-embed';
import { hiLineContactSchema } from './hiline-intake';

export const qrShopperIdentity = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ kind: z.enum(['vehicle', 'sign']).default('vehicle'), token: z.string().optional(), source: z.enum(['website','qr']).optional() }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    setResponseHeader('Cache-Control', 'no-store');
    const user = await requireVerifiedShopper(context.supabase);
    const website = data.kind === 'sign' && data.token === HILINE_EMBED_SIGN && data.source === 'website';
    const ready = entryReady(data.kind, undefined, website);
    let websiteContact = null;
    if (website && ready) {
      const result = await bindingRpc(context.supabase)('dave_qr_hiline_contact', {});
      if (result.error) throw new Error('Could not restore your verified chat. Please retry.');
      const parsed = hiLineContactSchema.safeParse(result.data);
      if (parsed.success) websiteContact = parsed.data;
    }
    return { ...user, ready, websiteContact };
  });