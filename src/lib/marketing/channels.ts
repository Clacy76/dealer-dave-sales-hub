export const CHANNELS = {
  facebook: { label: "Facebook", max: 63206, tags: 3, media: "Photo or carousel" },
  instagram: { label: "Instagram", max: 2200, tags: 15, media: "Square/portrait photo or carousel" },
  tiktok: { label: "TikTok", max: 2200, tags: 5, media: "Real vertical video required" },
  blog: { label: "Dealership blog", max: 20000, tags: 0, media: "Hero photo" },
  google_business: { label: "Google Business", max: 1500, tags: 0, media: "Photo" },
  x: { label: "X", max: 280, tags: 2, media: "Photo" },
  linkedin: { label: "LinkedIn", max: 3000, tags: 3, media: "Photo" },
  youtube: { label: "YouTube", max: 5000, tags: 5, media: "Real video required" },
} as const;
export type Channel = keyof typeof CHANNELS;
export const CHANNEL_IDS = Object.keys(CHANNELS) as Channel[];
export type PostStatus = "draft" | "submitted" | "approved" | "rejected" | "scheduled" | "published" | "failed";
export const STATUS_LABEL: Record<PostStatus, string> = { draft: "Draft", submitted: "Awaiting approval", approved: "Approved", rejected: "Changes requested", scheduled: "Scheduled", published: "Published", failed: "Failed" };

/** Mirror of the SQL marketing_transition rules, used to show only buttons the database will accept. */
export function allowedActions(p: { status: PostStatus; scope: "personal" | "official"; author: boolean; offer?: boolean }, who: { manager: boolean; repSelfApprovePersonal: boolean }) {
  const a: string[] = [];
  // Offer posts (a promotion or a discount claim) are never self-approved by a rep, on personal or official accounts.
  const canApprove = who.manager || (!p.offer && p.scope === "personal" && p.author && who.repSelfApprovePersonal);
  if (p.author && (p.status === "draft" || p.status === "rejected")) a.push("submit");
  if (p.status === "submitted" && canApprove) a.push("approve", "reject");
  if ((p.status === "approved" || p.status === "scheduled") && (p.author || who.manager)) a.push("schedule", "mark_published", "mark_failed");
  if (p.author && p.status !== "published" && p.status !== "draft") a.push("reopen");
  return a;
}
