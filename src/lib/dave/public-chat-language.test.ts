import { describe, expect, it, vi } from 'vitest';
import * as welcome from '@/lib/consumer/qr-welcome';
import { initialPublicChatLanguage, liveChatLanguage, liveOpeningInstruction, liveLanguageInstruction } from './public-chat-language';
describe('public conversation language wiring', () => {
  it('keeps a manual English choice after reload on a Spanish browser', () => expect(initialPublicChatLanguage('en', 'es-US')).toBe('en'));
  it('keeps a manual Spanish choice after reload on an English browser', () => expect(initialPublicChatLanguage('es', 'en-US')).toBe('es'));
  it('uses browser language only without a supported saved choice', () => {
    expect(initialPublicChatLanguage(null, 'es-MX')).toBe('es');
    expect(initialPublicChatLanguage('fr', 'fr-FR')).toBe('en');
  });
  it('uses the current selection rather than the original session language on voice restart', () => {
    expect(liveChatLanguage('es', 'en')).toBe('es');
    expect(liveChatLanguage('en', 'es')).toBe('en');
    expect(liveChatLanguage(undefined, 'es')).toBe('es');
  });
  it('preserves the exact dealership identity in both opening languages', () => {
    const dealer='Clay Cooley Volkswagen of Richardson';
    const greeting = vi.spyOn(welcome, 'shopperGreeting');
    liveOpeningInstruction(dealer,'es'); liveOpeningInstruction(dealer,'en');
    expect(greeting).toHaveBeenCalledWith({dealer},'es');
    expect(greeting).toHaveBeenCalledWith({dealer},'en');
    greeting.mockRestore();
    expect(liveLanguageInstruction('es')).toContain('Latin American Spanish');
  });
});