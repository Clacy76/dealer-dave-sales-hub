import { describe, expect, it } from 'vitest';
import { exactVehicleTitle, initialGreetingMessages } from './qr-welcome';
describe('resolved vehicle context and once-only opening admission', () => {
  it('uses the resolved exact Silverado trim without appending it twice', () => {
    expect(exactVehicleTitle({ title: '2019 Chevrolet Silverado 1500', trim: 'RST' })).toBe('2019 Chevrolet Silverado 1500 RST');
    expect(exactVehicleTitle({ title: '2019 Chevrolet Silverado 1500 RST', trim: 'RST' })).toBe('2019 Chevrolet Silverado 1500 RST');
  });
  it('never invents a trim when none is supplied', () => expect(exactVehicleTitle({ title: '2019 Chevrolet Silverado 1500', trim: null })).toBe('2019 Chevrolet Silverado 1500'));
  it('normalizes only the initial assistant turn, never adds duplicate greetings', () => {
    expect(initialGreetingMessages([{ role: 'dave', body: 'old' }], 'new')).toEqual([{ role: 'dave', body: 'new' }]);
    const messages = [{ role: 'dave', body: 'old' }, { role: 'customer', body: 'Question' }, { role: 'dave', body: 'Answer' }];
    expect(initialGreetingMessages(messages, 'new')).toBe(messages);
    expect(initialGreetingMessages([], 'new')).toHaveLength(1);
  });
});