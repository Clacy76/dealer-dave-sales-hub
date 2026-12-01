/**
 * vAuto/feed `Photo Url List` handling. Pure: keeps the source's own URLs in list
 * order, upgrades http to https (never invents a URL), drops invalid/private
 * entries and duplicates. Nothing here fetches an image.
 */
import { safeFeedUrl } from "../feeds/security";

export const MAX_SOURCE_PHOTOS = 100;
const boundary = /(?:[|;,\r\n]+)\s*(?=(?:https?:\/\/|\/\/))/i;

export function parseSourcePhotoUrls(raw: string | null | undefined) {
  const value = (raw ?? "").trim();
  const urls: string[] = [];
  let rejected = 0;
  if (!value) return { urls, rejected };
  let tokens: string[];
  if (value.startsWith("[")) {
    try { const p: unknown = JSON.parse(value); tokens = Array.isArray(p) ? p.filter((v): v is string => typeof v === "string") : [value]; }
    catch { tokens = [value]; }
  } else tokens = value.split(boundary);
  for (const t of tokens.map((v) => v.trim()).filter(Boolean)) {
    const upgraded = t.replace(/^http:\/\//i, "https://").replace(/^\/\//, "https://");
    const u = upgraded.length <= 2048 && !/\s/.test(upgraded) ? safeFeedUrl(upgraded) : null;
    if (!u) { rejected++; continue; }
    u.hash = "";
    const s = u.toString();
    if (!urls.includes(s) && urls.length < MAX_SOURCE_PHOTOS) urls.push(s);
  }
  return { urls, rejected };
}

/** Uploaded DealerIQ photos keep precedence; source URLs are the fallback. */
export function primaryPhoto(uploadedUrl: string | undefined, sourceUrls: readonly string[] | null | undefined) {
  return uploadedUrl ?? sourceUrls?.[0];
}
