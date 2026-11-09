// Stipulation states and pure rules (mirrors stip_transition / stip_portal_* in the database). Tested.
export const STIP_KINDS = ["income", "residence", "insurance", "id", "references", "employment"] as const;
export type StipKind = (typeof STIP_KINDS)[number];
export const KIND_LABEL: Record<StipKind, string> = {
  income: "Proof of income (pay stubs)", residence: "Proof of residence", insurance: "Proof of insurance",
  id: "Driver's license / ID", references: "Personal references", employment: "Employment verification",
};
/** Shown next to sensitive types so staff only request them when lawful and necessary. */
export const KIND_NOTE: Partial<Record<StipKind, string>> = {
  references: "Only request when your lender or program requires it.",
  employment: "Customer document only. Contacting an employer needs a separate authorized verification request.",
};
export type StipStatus = "missing" | "requested" | "uploaded" | "under_review" | "accepted" | "rejected" | "expired";
export const STATUS_LABEL: Record<StipStatus, string> = { missing: "Missing", requested: "Requested", uploaded: "Uploaded", under_review: "Under review", accepted: "Accepted", rejected: "Rejected", expired: "Expired" };
export const STATUS_TONE: Record<StipStatus, "red" | "amber" | "blue" | "green"> = { missing: "red", requested: "amber", uploaded: "blue", under_review: "blue", accepted: "green", rejected: "red", expired: "red" };
export const OUTSTANDING: StipStatus[] = ["missing", "requested", "rejected", "expired"];

export type StipAction = { action: "mark_requested" | "start_review" | "accept" | "reject" | "expire" | "remove"; label: string; managerOnly?: boolean };
export function stipActions(status: StipStatus, scan: string, manager: boolean): StipAction[] {
  const a: StipAction[] = [];
  if (["missing", "rejected", "expired"].includes(status)) a.push({ action: "mark_requested", label: "Mark requested" });
  if (status === "uploaded") a.push({ action: "start_review", label: "Start review", managerOnly: true });
  if ((status === "uploaded" || status === "under_review") && scan !== "infected") a.push({ action: "accept", label: "Accept", managerOnly: true });
  if (status === "uploaded" || status === "under_review") a.push({ action: "reject", label: "Reject", managerOnly: true });
  if (status === "requested") a.push({ action: "expire", label: "Mark expired" });
  if (["missing", "requested", "expired"].includes(status)) a.push({ action: "remove", label: "Remove" });
  return a.filter((x) => manager || !x.managerOnly);
}

export function progress(statuses: StipStatus[]) {
  const accepted = statuses.filter((s) => s === "accepted").length;
  const waiting = statuses.filter((s) => s === "uploaded" || s === "under_review").length;
  const outstanding = statuses.filter((s) => OUTSTANDING.includes(s)).length;
  return { total: statuses.length, accepted, waiting, outstanding, complete: statuses.length > 0 && accepted === statuses.length };
}

/** Reminder plan from the link creation time. Stops once nothing is outstanding or the link is revoked/expired. */
export function reminderPlan(createdAt: string, hours: number[], expiresAt: string, opts: { outstanding: number; revoked: boolean; now: number }) {
  if (opts.outstanding === 0 || opts.revoked) return [];
  const start = new Date(createdAt).getTime(), end = new Date(expiresAt).getTime();
  return [...hours].sort((a, b) => a - b).map((h) => start + h * 3600_000).filter((t) => t <= end).map((t) => ({ at: new Date(t).toISOString(), past: t < opts.now }));
}

export const MAX_BYTES = 10 * 1024 * 1024;
/** Accept only PDF/JPEG/PNG, detected from file bytes rather than the browser's claim. */
export function sniffMime(b: Uint8Array): "application/pdf" | "image/jpeg" | "image/png" | null {
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return "application/pdf";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  return null;
}
