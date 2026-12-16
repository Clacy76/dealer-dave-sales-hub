import { describe, expect, it } from 'vitest';
import { TRADE_OPENER, tradeIntentReply } from './trade-intent';

describe('Trade-in quick action opening', () => {
  it('asks about the current vehicle in the chosen language', () => {
    const en = tradeIntentReply(TRADE_OPENER.en, 'en');
    expect(en).toContain('What are you driving now?');
    expect(en).toMatch(/year, make, model and approximate mileage/);
    expect(tradeIntentReply(TRADE_OPENER.es, 'es')).toContain('¿Qué vehículo maneja ahora?');
  });
  it('never states a number or a value', () => {
    for (const lang of ['en', 'es'] as const) expect(tradeIntentReply(TRADE_OPENER[lang], lang)).not.toMatch(/[\d$]/);
  });
  it('leaves every other message to the existing chat', () => {
    expect(tradeIntentReply("What's my trade worth?", 'en')).toBeNull();
    expect(tradeIntentReply('Show me SUVs under 30000', 'en')).toBeNull();
  });
});
