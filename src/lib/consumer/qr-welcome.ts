import { assistantDisplayName } from '@/lib/assistant-brand';

/** Values come from the resolved public entry, never guessed from the URL or a model. */
export function exactVehicleTitle(vehicle: { title: string; trim?: string | null }): string {
  const title = vehicle.title.trim(), trim = vehicle.trim?.trim();
  return trim && !title.toLowerCase().endsWith(trim.toLowerCase()) ? `${title} ${trim}` : title;
}
export type WelcomeContext = { dealer: string; vehicle?: string; source?: 'qr' | 'website'; assistant?: string; salesperson?: string };
export function shopperGreeting(context: WelcomeContext, lang: 'en' | 'es' = 'en'): string {
  if (context.vehicle) return lang === 'es'
    ? `Gracias por preguntar por este ${context.vehicle} en ${context.dealer}. ¿Qué le gustaría saber?`
    : `Thanks for asking about this ${context.vehicle} at ${context.dealer}. What can I tell you about it?`;
  const rep = context.salesperson ? (lang === 'es' ? ` Está conectado a través de la tarjeta de ${context.salesperson}.` : ` You're connected through ${context.salesperson}'s card.`) : '';
  const name = assistantDisplayName(context.assistant);
  const assistant = name.endsWith('.') ? name : `${name}.`;
  const question = context.source === 'website' ? (lang === 'es' ? '¿Cómo le puedo ayudar hoy?' : 'How can I help you today?') : (lang === 'es' ? '¿Qué le trae por aquí hoy?' : 'What brings you in today?');
  return lang === 'es'
    ? `Bienvenido a ${context.dealer}. Soy ${assistant}${rep} ${question}`
    : `Welcome to ${context.dealer}. I'm ${assistant}${rep} ${question}`;
}
/** Only a fresh, greeting-only start may be normalized; never overwrite a returning transcript. */
export function initialGreetingMessages<T extends { role: string; body: string }>(messages: T[], greeting: string): (T | { role: 'dave'; body: string })[] {
  if (messages.length === 0) return [{ role: 'dave', body: greeting }];
  if (messages.length === 1 && messages[0]?.role === 'dave') return [{ ...messages[0], body: greeting }];
  return messages;
}