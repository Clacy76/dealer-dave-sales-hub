/** Public continuity only: never put account tokens, email or chat secrets in links. */
export type QrEntry = { kind: 'vehicle' | 'sign'; token: string; selected?: string; source?: 'website'|'qr' };
export function qrEntryPath(entry: QrEntry): string {
  const pattern = entry.kind === 'vehicle' ? /^[a-f0-9]{16}$/ : /^[a-f0-9]{32}$/;
  if (!pattern.test(entry.token)) throw new Error('Invalid dealership QR link');
  if (entry.selected && !/^[a-f0-9]{16}$/.test(entry.selected)) throw new Error('Invalid vehicle selection');
  const path = `/${entry.kind === 'vehicle' ? 'v' : 'talk'}/${entry.token}`;
  const params=new URLSearchParams();
  if(entry.kind==='sign'&&entry.selected)params.set('v',entry.selected);
  if(entry.source==='website')params.set('src','website');
  return params.size?`${path}?${params.toString()}`:path;
}
export function verifiedShopper(user: { id: string; email?: string; email_confirmed_at?: string; is_anonymous?: boolean } | null) {
  return !!user?.id && !!user.email && !!user.email_confirmed_at && user.is_anonymous !== true;
}
/** Owner-directed Nov 24: vehicle QR chat opens for server-verified email shoppers on the existing hashed-secret vehicle_chat RPCs. */
export const QR_VERIFIED_CONTRACT_READY: boolean = true;
/** Showroom/website sign chats bound to the verified account (docs/remediation/10). Flip only after that SQL is applied and re-tested. */
export const QR_SIGN_BINDING_READY: boolean = false;
/** Website-only release gate: requires proposals 10 + 11 and the reviewed typed-code email template. */
export const HILINE_WEBSITE_BINDING_READY: boolean = true;
export const entryReady = (kind: QrEntry['kind'], signReady = QR_SIGN_BINDING_READY, website = false) => kind === 'sign' ? website ? HILINE_WEBSITE_BINDING_READY : signReady : QR_VERIFIED_CONTRACT_READY;
export const QR_VERIFICATION_PENDING = 'Verified dealership chat setup is pending. You can still open My Chats or install D.A.I.V.E.';
/** Never enable from a browser setting or secret. Isolated database enforcement must pass first. */
export function requireQrVerifiedContract() {
  if (!QR_VERIFIED_CONTRACT_READY) throw new Error(QR_VERIFICATION_PENDING);
}