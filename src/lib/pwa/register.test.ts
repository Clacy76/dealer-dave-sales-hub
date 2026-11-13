import { describe, expect, it } from 'vitest';
import { swAllowed } from './register';
describe('service worker guard', () => {
  it('allows the published custom domain and published lovable URL', () => {
    expect(swAllowed('newlook.dealeriq.co', '', false, true)).toBe(true);
    expect(swAllowed('dealer-dave-sales-hub.lovable.app', '', false, true)).toBe(true);
  });
  it('refuses previews, dev, iframes and the kill switch', () => {
    expect(swAllowed('id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app', '', false, true)).toBe(false);
    expect(swAllowed('preview-2--x.lovable.app', '', false, true)).toBe(false);
    expect(swAllowed('abc.lovableproject.com', '', false, true)).toBe(false);
    expect(swAllowed('newlook.dealeriq.co', '', false, false)).toBe(false);
    expect(swAllowed('newlook.dealeriq.co', '', true, true)).toBe(false);
    expect(swAllowed('newlook.dealeriq.co', '?sw=off', false, true)).toBe(false);
  });
});
