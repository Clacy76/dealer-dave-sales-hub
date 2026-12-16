/** What a shopper tapped on the QR welcome before verifying. A label only: it never authorizes chat or creates a request. */
export type QrIntent = 'trade';
export const parseQrIntent = (value: unknown): QrIntent | null => value === 'trade' ? 'trade' : null;
/** Carries the choice through the emailed link, which may open in a new tab. */
export function withQrIntent(path: string, intent: QrIntent | null): string {
  return intent ? `${path}${path.includes('?') ? '&' : '?'}intent=${intent}` : path;
}
const key = (token: string) => `dealeriq.qr-intent:${token}`;
export function saveQrIntent(token: string, intent: QrIntent | null) {
  try { if (intent) sessionStorage.setItem(key(token), intent); else sessionStorage.removeItem(key(token)); } catch { /* optional device continuity */ }
  if (!intent) stripIntent();
}
export function loadQrIntent(token: string): QrIntent | null {
  const fromLink = parseQrIntent(new URLSearchParams(window.location.search).get('intent'));
  if (fromLink) return fromLink;
  try { return parseQrIntent(sessionStorage.getItem(key(token))); } catch { return null; }
}
function stripIntent() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has('intent')) return;
  url.searchParams.delete('intent');
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
}
