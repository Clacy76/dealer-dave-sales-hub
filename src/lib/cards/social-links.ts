export const SOCIAL_PLATFORMS = ["facebook", "instagram", "linkedin"] as const;
export type SocialPlatform = typeof SOCIAL_PLATFORMS[number];
export type SocialLinks = Record<SocialPlatform, string>;
export const SOCIAL_LABELS: Record<SocialPlatform, string> = { facebook: "Facebook", instagram: "Instagram", linkedin: "LinkedIn" };
const hosts: Record<SocialPlatform, string[]> = { facebook: ["facebook.com", "www.facebook.com", "m.facebook.com"], instagram: ["instagram.com", "www.instagram.com"], linkedin: ["linkedin.com", "www.linkedin.com"] };

/** Only public provider links; never accept passwords, OAuth codes, or lookalike hosts. */
export function normalizeSocialLink(platform: SocialPlatform, raw: string): string {
  const text = raw.trim();
  if (!text) return "";
  let url: URL;
  try { url = new URL(text); } catch { throw new Error(`Enter a full https://${platform}.com profile link.`); }
  if (url.protocol !== "https:" || !hosts[platform].includes(url.hostname) || url.port || url.username || url.password || url.pathname === "/") {
    throw new Error(`Enter a valid HTTPS ${SOCIAL_LABELS[platform]} profile link.`);
  }
  if (text.length > 500 || /(?:oauth|login|dialog|checkpoint)/i.test(url.pathname)) throw new Error(`Use your public ${SOCIAL_LABELS[platform]} profile link, not a sign-in or authorization link.`);
  // Tracking and fragments are not needed for profile destinations.
  url.search = ""; url.hash = "";
  return url.toString();
}
export function savedSocialLinks(prefs: unknown): SocialLinks {
  const saved = prefs && typeof prefs === "object" && !Array.isArray(prefs) ? (prefs as Record<string, unknown>)["socialLinks"] : null;
  const result: SocialLinks = { facebook: "", instagram: "", linkedin: "" };
  if (saved && typeof saved === "object") for (const platform of SOCIAL_PLATFORMS) {
    const raw = (saved as Record<string, unknown>)[platform];
    if (typeof raw === "string") try { result[platform] = normalizeSocialLink(platform, raw); } catch { /* Invalid legacy values are never rendered as links. */ }
  }
  return result;
}