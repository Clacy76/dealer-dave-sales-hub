import { z } from 'zod';
import type { VinDecodeResult } from './vin.functions';
import { parseVpic, validateVin } from './vin';

/** Server-side NHTSA vPIC decode (fixed public endpoint, 8 s timeout, 200 KB cap, no redirects). Stores nothing. */
export async function decodeVinServer(data: { vin: string }): Promise<VinDecodeResult> {
    const v = validateVin(data.vin);
    if (!v.ok) return { vehicle: null, error: { kind: 'invalid', message: v.error ?? 'Invalid VIN.' } };
    try {
      const res = await fetch(`https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${v.vin}?format=json`, { signal: AbortSignal.timeout(8000), redirect: 'manual', headers: { accept: 'application/json' } });
      if (!res.ok) throw new Error(`status ${res.status}`);
      const reader = res.body?.getReader(); if (!reader) throw new Error('empty');
      const chunks: Uint8Array[] = []; let n = 0;
      for (;;) { const { done, value } = await reader.read(); if (done) break; n += value.length; if (n > 200_000) { await reader.cancel(); throw new Error('too large'); } chunks.push(value); }
      const buf = new Uint8Array(n); let o = 0; for (const c of chunks) { buf.set(c, o); o += c.length; }
      const json = z.object({ Results: z.array(z.record(z.string(), z.string().nullable().optional())).min(1) }).parse(JSON.parse(new TextDecoder().decode(buf)));
      const row = json.Results[0];
      if (!row) throw new Error('empty result');
      const vehicle = parseVpic(row, v.vin);
      if (!vehicle.year && !vehicle.make && !vehicle.model) return { vehicle: null, error: { kind: 'no_match', message: 'NHTSA has no details for this VIN. Double-check it, or enter the details yourself.' } };
      return { vehicle, error: null };
    } catch (e) {
      const timeout = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');
      console.error('decodeVehicleVin failed', e instanceof Error ? e.message : 'unknown');
      return { vehicle: null, error: { kind: timeout ? 'timeout' : 'unavailable', message: timeout ? 'The VIN lookup took too long. Try again, or enter the details yourself.' : 'The VIN lookup service is unavailable right now. Try again, or enter the details yourself.' } };
    }
}
