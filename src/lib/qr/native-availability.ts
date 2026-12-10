const RICHARDSON = '9a8a1f4c-9214-4462-a0f4-74ce194f03f6';
const ORIGIN = 'https://newlook.dealeriq.co';

/** Only Richardson's owner-approved native printed links bypass customer-display
 * approval. Stock availability, exact mapping and tenant boundaries still apply. */
export function richardsonPrintedAvailable(token: string, vehicle: Record<string, unknown> | null, destination: Record<string, unknown> | null, connection: Record<string, unknown> | null): boolean | null {
  if (!vehicle || vehicle['dealership_id'] !== RICHARDSON || vehicle['public_token'] !== token) return null;
  if (!destination || !connection || destination['vehicle_id'] !== vehicle['id'] || destination['dealership_id'] !== RICHARDSON || destination['external_dealer_id'] !== RICHARDSON || destination['external_vehicle_id'] !== token || destination['destination_url'] !== `${ORIGIN}/v/${token}` || destination['status'] !== 'verified' || !destination['verified_at'] || connection['dealership_id'] !== RICHARDSON || connection['external_dealer_id'] !== RICHARDSON || connection['path_pattern'] !== '/v/{vehicle_id}' || connection['allowed_origin'] !== ORIGIN) return null;
  return vehicle['status'] === 'available' && vehicle['missing_since'] == null;
}