import { describe, expect, it } from 'vitest';
import { stickerBlockers, samePublishedDesign } from './readiness';
import { defaultLayout, preset } from './model';

const config = preset('label');
const connection = { allowed_origin: 'https://fixture.example.com', path_pattern: '/dealers/{dealer_id}/vehicles/{vehicle_id}', external_dealer_id: 'qa' };
const destination = { vehicle_id: 'car', dealership_id: 'dealer', external_dealer_id: 'qa', external_vehicle_id: 'CAR1', destination_url: 'https://fixture.example.com/dealers/qa/vehicles/CAR1', status: 'verified', verified_at: '2026-11-18' };
const input = { dealer: 'dealer', config, layout: defaultLayout, version: { state: 'published', config }, connection, selected: ['car'], destinations: [destination], editable: true };
describe('live sticker gates', () => {
  it('recognizes the exact approved dealer-scoped QR path and published design', () => expect(stickerBlockers(input)).toEqual([]));
  it('draft blocks even when QR is trusted', () => expect(stickerBlockers({ ...input, version: { state: 'draft', config } }).map(b => b.setup)).toContain('templates'));
  it('missing connection and mappings produce separate actionable blockers', () => {
    const b = stickerBlockers({ ...input, connection: null, destinations: [] });
    expect(b).toHaveLength(2); expect(b.every(x => x.setup === 'connection')).toBe(true);
  });
  it('unverified and other-dealer destinations cannot unlock exports', () => {
    for (const d of [{ ...destination, status: 'pending' }, { ...destination, dealership_id: 'other' }, { ...destination, destination_url: 'https://evil.example.com/car' }]) expect(stickerBlockers({ ...input, destinations: [d] }).length).toBeGreaterThan(0);
  });
  it('unsaved design edits cannot print a different published snapshot', () => expect(samePublishedDesign({ ...config, cta: 'Edited' }, input.version)).toBe(false));
  it('sheet calibration remains independent of immutable published design', () => expect(samePublishedDesign(config, { state: 'published', config: { ...config, sheet: { ...defaultLayout, offsetX: 1 } } })).toBe(true));
  it('read errors, excess batch and unauthorized staff fail closed', () => {
    expect(stickerBlockers({ ...input, readError: true }).length).toBeGreaterThan(0);
    expect(stickerBlockers({ ...input, editable: false }).length).toBeGreaterThan(0);
    expect(stickerBlockers({ ...input, selected: Array.from({ length: 501 }, (_, i) => String(i)) }).some(b => b.message.includes('500'))).toBe(true);
  });
});