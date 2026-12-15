/**
 * Email security scanners open links before people do, which uses up one-time sign-in links.
 * Emails point at /auth/confirm on the app instead; the token is only redeemed when the person clicks.
 */
export type ConfirmType = "signup" | "invite" | "magiclink" | "recovery" | "email_change";
const TYPES: ConfirmType[] = ["signup", "invite", "magiclink", "recovery", "email_change"];

export function clickToConfirmUrl(verifyUrl: string, fallbackOrigin: string): string {
  try {
    const u = new URL(verifyUrl);
    const token = u.searchParams.get("token");
    const type = u.searchParams.get("type") as ConfirmType | null;
    if (!token || !type || !TYPES.includes(type)) return verifyUrl;
    let origin = fallbackOrigin, next = "/app";
    const redirect = u.searchParams.get("redirect_to");
    if (redirect) {
      try {
        const r = new URL(redirect);
        if (r.protocol === "https:" || r.hostname === "localhost") {
          origin = r.origin;
          // /auth?next=… peels the nested destination; /reset-password?next=… must keep the full path
          // or recovery lands on Sales/dashboard and never shows the new-password form.
          next = r.pathname === "/" || r.pathname === "/auth"
            ? (r.searchParams.get("next") ?? "/app")
            : r.pathname + r.search;
        }
      } catch { /* keep fallback */ }
    }
    const out = new URL("/auth/confirm", origin);
    out.searchParams.set("token_hash", token); out.searchParams.set("type", type); out.searchParams.set("next", next.startsWith("/") && !next.startsWith("//") ? next : "/app");
    return out.toString();
  } catch { return verifyUrl; }
}
