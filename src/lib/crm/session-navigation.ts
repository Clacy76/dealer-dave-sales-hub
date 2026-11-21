import { sessionActivity, type ShopperSession } from './shopper-sessions';

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export function sessionSearch(search: Record<string, unknown>): { shopperSession?: string; sessionKind?: 'vehicle' | 'website' } {
  const id = search['shopperSession'], kind = search['sessionKind'];
  return typeof id === 'string' && uuid.test(id) && (kind === 'vehicle' || kind === 'website') ? { shopperSession: id, sessionKind: kind } : {};
}
/** A deep link is a pointer, never an access grant; transcript readers still check tenant + RLS. */
export function shopperSessionLink(dealer: string, kind: 'vehicle' | 'website', id: string): string {
  if (!uuid.test(dealer) || !uuid.test(id)) throw new Error('Invalid session link');
  return `/d/${dealer}/conversations?shopperSession=${id}&sessionKind=${kind}`;
}
export function orderedShopperSessions(rows: ShopperSession[], observed: Record<string, string>, now: number): ShopperSession[] {
  return [...rows].sort((a, b) => {
    const aa = sessionActivity(a, observed[`${a.kind}:${a.id}`] ?? null, now), bb = sessionActivity(b, observed[`${b.kind}:${b.id}`] ?? null, now);
    return Number(bb.recent) - Number(aa.recent) || (bb.lastAt ?? b.createdAt).localeCompare(aa.lastAt ?? a.createdAt) || a.id.localeCompare(b.id);
  });
}