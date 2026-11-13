// Preview hosts require a Lovable login, so invitation links always point at the live staff site.
export const LIVE_STAFF_ORIGIN = "https://newlook.dealeriq.co";
export function inviteLink(token: string, hostname = window.location.hostname, origin = window.location.origin) {
  const base = /(^id-preview--|lovableproject\.com$|^localhost$|^127\.)/.test(hostname) ? LIVE_STAFF_ORIGIN : origin;
  return `${base}/invite/${token}`;
}
