import { createServerFn } from '@tanstack/react-start';
import { setResponseHeader } from '@tanstack/react-start/server';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { z } from 'zod';
import { requireVerifiedShopper } from './qr-entry.server';
import { entryReady } from './qr-entry';

export const qrShopperIdentity = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ kind: z.enum(['vehicle', 'sign']).default('vehicle') }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    setResponseHeader('Cache-Control', 'no-store');
    const user = await requireVerifiedShopper(context.supabase);
    return { ...user, ready: entryReady(data.kind) }; // Sign chats: account binding; vehicle chats: still pending.
  });