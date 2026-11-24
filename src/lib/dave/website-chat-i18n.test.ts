import { describe, expect, it } from 'vitest';
import { CHAT_COPY, ENTRY_COPY, SPEECH_LOCALE } from './website-chat-i18n';
import { shoppingFiltersFromMessage } from './shopping';
import { criteriaFromMessage } from './dealer-search';
import { guardReply } from './vehicle-chat-guard';
import { shopperGreeting } from '@/lib/consumer/qr-welcome';

describe('Hi Line website chat EN/ES', () => {
  it('has the same copy keys in both languages', () => {
    expect(Object.keys(ENTRY_COPY.es).sort()).toEqual(Object.keys(ENTRY_COPY.en).sort());
    expect(Object.keys(CHAT_COPY.es).sort()).toEqual(Object.keys(CHAT_COPY.en).sort());
  });
  it('uses es-US for Spanish speech', () => { expect(SPEECH_LOCALE.es).toBe('es-US'); expect(SPEECH_LOCALE.en).toBe('en-US'); });
  it('keeps dealer names unchanged in Spanish', () => {
    expect(ENTRY_COPY.es.consent('Hi Line Motors')).toContain('Hi Line Motors');
    expect(shopperGreeting({ dealer: 'Hi Line Motors', source: 'website' }, 'es')).toContain('Bienvenido a Hi Line Motors');
  });
  it('reads "Busco una SUV por menos de $25,000" as an SUV shopping filter under $25,000', () => {
    const f = shoppingFiltersFromMessage('Busco una SUV por menos de $25,000');
    expect(f.body).toBe('suv'); expect(f.maxPrice).toBe(25000);
    const c = criteriaFromMessage('Busco una SUV por menos de $25,000');
    expect(c.maxPrice).toBe(25000); expect(c.text).toBe('suv');
  });
  it('treats Spanish mileage as miles, not price', () => {
    const f = shoppingFiltersFromMessage('una troca usada con menos de 60,000 millas');
    expect(f.body).toBe('truck'); expect(f.maxMileage).toBe(60000); expect(f.maxPrice ?? null).toBeNull();
    expect(criteriaFromMessage('menos de 60,000 millas').maxPrice).toBeNull();
  });
  it('does not treat a Spanish monthly payment as a price ceiling', () => {
    expect(shoppingFiltersFromMessage('pago de menos de $400 al mes').maxPrice ?? null).toBeNull();
  });
  it('Spanish finance fallback stays Spanish', () => {
    expect(guardReply('Su pago sería 5.9% APR', { price: null, msrp: null, mileage: null }, 'es')).toMatch(/^Prefiero no adivinar/);
  });
});
