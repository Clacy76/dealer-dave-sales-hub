import type { PublicVehicleView } from '@/lib/qr/vehicle-public';
import { guidanceKind, vehicleGuidance } from './vehicle-guidance';
import type { SpecSheet } from './vehicle-specs';
/** Caller must first validate the chat secret and same-dealer selected vehicle through shoppingInventory. Read only. */
export async function publicVehicleGuidance(messages: {role:string;body:string}[], vehicle: PublicVehicleView, language: 'en' | 'es') {
  const kind = guidanceKind(messages); if (!kind) return null;
  let sheet: SpecSheet | null = null;
  if (kind === 'towing' && vehicle.vin) {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const cached = await supabaseAdmin.from('vehicle_spec_sheets').select('specs').eq('vin', vehicle.vin).limit(1).maybeSingle();
    const data = cached.data?.specs;
    if (data && typeof data === 'object' && !Array.isArray(data) && data['verified'] && typeof data['verified'] === 'object' && !Array.isArray(data['verified'])) {
      const verified: Record<string,string> = {};
      for (const [key,value] of Object.entries(data['verified'])) if (typeof value === 'string') verified[key] = value;
      sheet = {source:'Cached VIN decode',verified,unknown:[]};
    }
  }
  return vehicleGuidance(messages, vehicle, sheet, language);
}