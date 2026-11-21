import { createServerFn } from '@tanstack/react-start';
import { setResponseHeader } from '@tanstack/react-start/server';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { requireVerifiedShopper } from './qr-entry.server';

export const qrShopperIdentity = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader('Cache-Control', 'no-store');
    const user = await requireVerifiedShopper(context.supabase);
    return { ...user, ready: false }; // No live database binding contract has been approved.
  });