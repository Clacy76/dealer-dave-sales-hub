/** Only absolute https URLs without credentials may be followed from a permanent QR. */
export function safeTarget(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || u.username || u.password) return null;
    return u.toString();
  } catch {
    return null;
  }
}
export const isQrToken = (t: string) => /^[a-z0-9]{8,32}$/.test(t);
export const permanentQrPath = (token: string) => `/v/${token}`;
