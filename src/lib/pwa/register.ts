/** The ONLY service-worker registrar. Never registers in dev, iframes or Lovable previews. */
const PREVIEW_LABEL = /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/;
export function swAllowed(hostname: string, search: string, inIframe: boolean, prod: boolean) {
  const h = hostname.toLowerCase(), label = h.split('.')[0] ?? '';
  if (!prod || inIframe || new URLSearchParams(search).get('sw') === 'off') return false;
  if (['.lovable.app', '.gpt-eng.com', '.gptengineer.run'].some(d => h.endsWith(d)) && (PREVIEW_LABEL.test(label) || /^project--.+-dev$/.test(label))) return false;
  if (['lovableproject.com', 'lovableproject-dev.com', 'beta.lovable.dev'].some(d => h === d || h.endsWith('.' + d))) return false;
  return true;
}
async function unregisterOurs() {
  const regs = await navigator.serviceWorker.getRegistrations();
  await Promise.all(regs.filter(r => (r.active ?? r.installing ?? r.waiting)?.scriptURL.endsWith('/sw.js')).map(r => r.unregister()));
}
export function registerAppServiceWorker() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  let iframe = true; try { iframe = window.self !== window.top; } catch { /* cross-origin parent */ }
  if (!swAllowed(window.location.hostname, window.location.search, iframe, import.meta.env.PROD)) { void unregisterOurs().catch(() => {}); return; }
  void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
}
