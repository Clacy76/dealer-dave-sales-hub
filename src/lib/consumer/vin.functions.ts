import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { type DecodedVehicle } from './vin';

export type VinDecodeResult = { vehicle: DecodedVehicle | null; error: null | { kind: 'invalid' | 'timeout' | 'unavailable' | 'no_match'; message: string } };

/** Server-side NHTSA vPIC decode (fixed public endpoint, 8 s timeout, 200 KB cap, no redirects). Stores nothing. */
export const decodeVehicleVin = createServerFn({ method: 'POST' })
  .inputValidator(i => z.object({ vin: z.string().max(40) }).parse(i))
  .handler(async ({ data }) => (await import('./vin.server')).decodeVinServer(data));
