import { shopperGreeting, type WelcomeContext } from '@/lib/consumer/qr-welcome';
export type PublicChatLanguage = 'en' | 'es';
export const PUBLIC_CHAT_LANGUAGE_KEY = 'dealeriq.publicChatLanguage';

/** A manual public-chat choice wins over browser locale; no transcript or identity is stored. */
export function initialPublicChatLanguage(saved: string | null, locale: string): PublicChatLanguage {
  return saved === 'en' || saved === 'es' ? saved : locale.toLowerCase().startsWith('es') ? 'es' : 'en';
}

export function liveChatLanguage(value: unknown, stored: unknown): PublicChatLanguage {
  return value === 'en' || value === 'es' ? value : stored === 'es' ? 'es' : 'en';
}

export function liveLanguageInstruction(lang: PublicChatLanguage) {
  return lang === 'es' ? 'Language: speak natural Latin American Spanish. Keep dealership and vehicle names exactly as supplied.' : 'Language: speak American English. Keep dealership and vehicle names exactly as supplied.';
}

export function liveOpeningInstruction(dealer: string, lang: PublicChatLanguage, context: Omit<WelcomeContext, 'dealer'> = {}) {
  const greeting = shopperGreeting({ ...context, dealer }, lang);
  return `Say exactly: ${JSON.stringify(greeting)} Say the dealership name exactly as written. Pronounce D.A.I.V.E. as Dave. Then stop and listen. Do not add anything.`;
}