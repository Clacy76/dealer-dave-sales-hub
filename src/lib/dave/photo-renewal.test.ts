import { describe, expect, it } from 'vitest';
import { mayRenew, RENEW_EVERY_MS } from './photo-renewal';

describe('renewing a failed customer photo link', () => {
  it('asks once per car, then waits before asking again so a missing picture cannot loop', () => {
    const asked = new Map<string, number>();
    expect(mayRenew(asked, 'car-a', 1_000)).toBe(true);
    expect(mayRenew(asked, 'car-a', 1_000 + RENEW_EVERY_MS - 1)).toBe(false);
    expect(mayRenew(asked, 'car-b', 2_000)).toBe(true);
    expect(mayRenew(asked, 'car-a', 1_000 + RENEW_EVERY_MS)).toBe(true);
  });
});
