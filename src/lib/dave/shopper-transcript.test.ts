import { describe, expect, it } from 'vitest';
import { hasShopperExchange, shopperTranscript } from './shopper-transcript';
describe('current shopper transcript', () => {
  it('requires a customer turn and subsequent assistant reply, not just the greeting', () => {
    expect(hasShopperExchange([{role:'dave',body:'Hello'}])).toBe(false);
    expect(hasShopperExchange([{role:'dave',body:'Hello'},{role:'customer',body:'Towing?'}])).toBe(false);
    expect(hasShopperExchange([{role:'customer',body:'Towing?'},{role:'dave',body:'Which axle?'}])).toBe(true);
  });
  it('exports visible voice/text only, preserving price and vehicle and excluding private roles', () => {
    const result = shopperTranscript([{role:'customer',body:'Silverado 199745?'},{role:'dave',body:'$26,998'},{role:'system',body:'PRIVATE'}], '2019 Chevrolet Silverado 1500 RST', 'en');
    expect(result).toContain('You: Silverado 199745?'); expect(result).toContain('D.A.I.V.E.: $26,998'); expect(result).not.toContain('PRIVATE');
  });
});