import { expect, it } from 'vitest';
import { BLACK_FRIDAY_END, BLACK_FRIDAY_SETUP_DISCOUNT, blackFridayActive, BLACK_FRIDAY_INQUIRY } from './black-friday';
it('offers 50% off setup, not monthly pricing',()=>{expect(BLACK_FRIDAY_SETUP_DISCOUNT).toBe(0.5);});
it('includes Nov 30 11:59:59 PM Chicago and expires at the next midnight',()=>{
  expect(blackFridayActive(Date.parse('2026-12-01T05:59:59.999Z'))).toBe(true);
  expect(BLACK_FRIDAY_END).toBe(Date.parse('2026-12-01T00:00:00-06:00'));
  expect(blackFridayActive(BLACK_FRIDAY_END)).toBe(false);
  expect(blackFridayActive(BLACK_FRIDAY_END+1)).toBe(false);
});
it('uses attributed inquiry rather than undiscounted checkout',()=>{const u=new URL(BLACK_FRIDAY_INQUIRY);expect(u.origin).toBe('https://dealeriq.co');expect(u.pathname).toBe('/contact');expect(u.searchParams.get('utm_campaign')).toBe('black_friday_2026');});