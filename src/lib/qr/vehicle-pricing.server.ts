import { supabaseAdmin } from '@/integrations/supabase/client.server';
import { richardsonPrintedAvailable } from './native-availability';

/** Owner-approved printed retail pricing only; never changes public visibility or photo approval. */
export async function printedVehiclePriceApproved(token: string, vehicle: Record<string, unknown>): Promise<boolean> {
  if (vehicle['dealership_id'] !== '9a8a1f4c-9214-4462-a0f4-74ce194f03f6' || vehicle['public_token'] !== token || typeof vehicle['id'] !== 'string') return false;
  const [destination, connection] = await Promise.all([
    supabaseAdmin.from('vehicle_destinations').select('vehicle_id,dealership_id,external_dealer_id,external_vehicle_id,destination_url,status,verified_at').eq('vehicle_id', vehicle['id']).eq('dealership_id', vehicle['dealership_id']).maybeSingle(),
    supabaseAdmin.from('print_connections').select('dealership_id,external_dealer_id,path_pattern,allowed_origin').eq('dealership_id', vehicle['dealership_id']).maybeSingle(),
  ]);
  return !destination.error && !connection.error && richardsonPrintedAvailable(token, vehicle, destination.data, connection.data) === true;
}