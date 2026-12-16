import { describe, expect, it } from 'vitest';
import { parseQrIntent, withQrIntent } from './qr-intent';

describe('QR welcome intent', () => {
  it('accepts only the trade-in choice', () => {
    expect(parseQrIntent('trade')).toBe('trade');
    expect(parseQrIntent('appraisal')).toBeNull();
    expect(parseQrIntent(null)).toBeNull();
  });
  it('keeps the printed link unchanged unless trade-in was chosen', () => {
    expect(withQrIntent('/talk/abc', null)).toBe('/talk/abc');
    expect(withQrIntent('/talk/abc', 'trade')).toBe('/talk/abc?intent=trade');
    expect(withQrIntent('/talk/abc?v=1', 'trade')).toBe('/talk/abc?v=1&intent=trade');
  });
});
