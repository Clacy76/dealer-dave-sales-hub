import type { PublicVehicleView } from '@/lib/qr/vehicle-public';
import type { ShoppingVehicle } from './shopping';
import { isWalkaroundTurn, walkaroundReply, type WalkaroundTurn } from './walkaround';
import type { SpecSheet } from './vehicle-specs';
/** Call only after existing chat secret and same-dealer selected vehicle authorization. No paid calls or writes. */
export async function publicWalkaroundReply(messages:WalkaroundTurn[],vehicle:PublicVehicleView,inventory:ShoppingVehicle[],lookupOk:boolean,language:'en'|'es') {
  if(!isWalkaroundTurn(messages))return null;
  let sheet:SpecSheet|null=null;
  if(vehicle.vin) {
    const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
    const cached=await supabaseAdmin.from('vehicle_spec_sheets').select('specs').eq('vin',vehicle.vin).limit(1).maybeSingle();
    const data=cached.data?.specs;
    if(data&&typeof data==='object'&&!Array.isArray(data)&&data['verified']&&typeof data['verified']==='object'&&!Array.isArray(data['verified'])) {
      const verified:Record<string,string>={};
      for(const [key,value] of Object.entries(data['verified']))if(typeof value==='string')verified[key]=value;
      sheet={source:'Cached VIN decode',verified,unknown:[]};
    }
  }
  return walkaroundReply(messages,vehicle,sheet,inventory,lookupOk,language);
}