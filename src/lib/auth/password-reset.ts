import { z } from "zod";

/** Client-safe rules for staff password resets that may also go to a recovery email. */
export const passwordResetSchema = z.object({
  email: z.string().trim().email().max(254).transform(e => e.toLowerCase()),
  origin: z.string().max(200).optional(),
  next: z.string().max(500).optional(),
});

const PRIMARY = "https://newlook.dealeriq.co";

/** Reset links only return to DealerIQ hosts; anything else falls back to the primary site. */
export function safeResetOrigin(origin: string | undefined): string {
  if (!origin) return PRIMARY;
  try {
    const u = new URL(origin);
    if (u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1")) return u.origin;
    if (u.protocol !== "https:") return PRIMARY;
    if (u.hostname === "newlook.dealeriq.co" || u.hostname.endsWith(".lovable.app")) return u.origin;
  } catch { /* fall through */ }
  return PRIMARY;
}

/** The same reset link goes to the sign-in email and, when saved, the recovery email. */
export function resetRecipients(primary: string, recovery: string | null | undefined): string[] {
  const list = [primary.trim().toLowerCase()];
  const r = recovery?.trim().toLowerCase();
  if (r && !list.includes(r)) list.push(r);
  return list;
}

export const recoveryEmailSchema = z.string().trim().email("Enter a valid recovery email").max(254).transform(e => e.toLowerCase());
