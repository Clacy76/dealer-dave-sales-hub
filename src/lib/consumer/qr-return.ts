import { qrEntryPath, type QrEntry } from './qr-entry';

/** Navigation only, not admission: reject every noncanonical path and extra query key. */
export function safeQrReturn(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 200 || !/^\/(v|talk)\/[a-f0-9]+(?:\?[^#]*)?$/.test(value)) return null;
  try {
    const url = new URL(value, 'https://navigation.invalid');
    const match = /^\/(v|talk)\/([a-f0-9]+)$/.exec(url.pathname);
    if (!match?.[2]) return null;
    const kind = match[1] === 'v' ? 'vehicle' : 'sign';
    for (const key of url.searchParams.keys()) {
      if (key !== 'src' && !(kind === 'sign' && key === 'v')) return null;
      if (url.searchParams.getAll(key).length !== 1) return null;
    }
    const source = url.searchParams.get('src');
    if (source !== null && source !== 'website') return null;
    const selected = url.searchParams.get('v');
    return qrEntryPath({ kind, token: match[2], ...(source === 'website' ? { source } : {}), ...(selected !== null ? { selected } : {}) });
  } catch { return null; }
}

const KEY = 'dealeriq.qr.return:';
export function rememberQrReturn(entry: QrEntry, dealer: string, vehicle: string) {
  const path = qrEntryPath(entry);
  try { sessionStorage.setItem(KEY + path, JSON.stringify({ dealer: dealer.slice(0, 120), vehicle: vehicle.slice(0, 160), kind: entry.kind })); } catch { /* optional labels only */ }
}
export function qrReturnLabel(path: string): string {
  const safe = safeQrReturn(path);
  if (!safe) return 'dealership';
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(KEY + safe) ?? 'null');
    if (value && typeof value === 'object') {
      const row = value as Record<string, unknown>;
      const label = row['kind'] === 'vehicle' ? row['vehicle'] : row['dealer'];
      if (typeof label === 'string' && label.trim()) return label.slice(0, 160);
    }
  } catch { /* optional labels only */ }
  return safe.startsWith('/v/') ? 'vehicle' : 'dealership';
}