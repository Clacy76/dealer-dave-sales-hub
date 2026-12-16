import type { PublicChatLanguage } from './public-chat-language';

/** The shopper's own opening line when they tap Trade-in before verifying. Sent through the normal chat turn. */
export const TRADE_OPENER: Record<PublicChatLanguage, string> = {
  en: "I'm looking to trade in my vehicle.",
  es: 'Quiero dar mi vehículo a cambio.',
};
/** First trade-in question only; later turns use the normal chat. Never states a value: that takes the team's in-person appraisal. */
const TRADE_REPLY: Record<PublicChatLanguage, string> = {
  en: "Happy to help you explore trading. What are you driving now? The year, make, model and approximate mileage help our team. I can't give a trade value here; that takes an in-person appraisal.",
  es: 'Con gusto le ayudo a explorar un intercambio. ¿Qué vehículo maneja ahora? El año, marca, modelo y millaje aproximado ayudan a nuestro equipo. Aquí no puedo dar un valor de intercambio; eso requiere una evaluación en persona.',
};
const same = (a: string, b: string) => a.trim().replace(/[.!]+$/, '').toLowerCase() === b.replace(/[.!]+$/, '').toLowerCase();
export function tradeIntentReply(message: string, language: PublicChatLanguage): string | null {
  return Object.values(TRADE_OPENER).some(opener => same(message, opener)) ? TRADE_REPLY[language] : null;
}
