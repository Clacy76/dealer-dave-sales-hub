/** Pure Dave follow-up rules. No I/O: scheduling, compliance gates and template rendering. */
export type Channel = "sms" | "email" | "phone";
export type TriggerKind = "new_qr_lead" | "unanswered_inquiry" | "post_test_drive" | "missed_appointment" | "stalled_deal" | "long_term_nurture";
export type Step = { offsetMinutes: number; channel: Channel; templateId?: string | null };
export type Hours = { businessStart: string; businessEnd: string; quietStart: string; quietEnd: string };

export const TRIGGERS: { kind: TriggerKind; label: string }[] = [
  { kind: "new_qr_lead", label: "New Dave QR lead" },
  { kind: "unanswered_inquiry", label: "Unanswered inquiry" },
  { kind: "post_test_drive", label: "Post test drive" },
  { kind: "missed_appointment", label: "Missed appointment" },
  { kind: "stalled_deal", label: "Stalled deal" },
  { kind: "long_term_nurture", label: "Long-term nurture" },
];
const D = 1440;
export const PRESET_STEPS: Record<TriggerKind, Step[]> = {
  new_qr_lead: [{ offsetMinutes: 0, channel: "sms" }, { offsetMinutes: D, channel: "email" }, { offsetMinutes: 3 * D, channel: "sms" }, { offsetMinutes: 7 * D, channel: "email" }, { offsetMinutes: 14 * D, channel: "sms" }, { offsetMinutes: 30 * D, channel: "email" }],
  unanswered_inquiry: [{ offsetMinutes: 60, channel: "sms" }, { offsetMinutes: D, channel: "email" }, { offsetMinutes: 3 * D, channel: "phone" }, { offsetMinutes: 7 * D, channel: "email" }],
  post_test_drive: [{ offsetMinutes: 120, channel: "sms" }, { offsetMinutes: D, channel: "phone" }, { offsetMinutes: 3 * D, channel: "email" }],
  missed_appointment: [{ offsetMinutes: 30, channel: "sms" }, { offsetMinutes: D, channel: "phone" }, { offsetMinutes: 3 * D, channel: "email" }],
  stalled_deal: [{ offsetMinutes: 3 * D, channel: "phone" }, { offsetMinutes: 7 * D, channel: "email" }, { offsetMinutes: 14 * D, channel: "sms" }],
  long_term_nurture: [{ offsetMinutes: 30 * D, channel: "email" }, { offsetMinutes: 60 * D, channel: "email" }, { offsetMinutes: 90 * D, channel: "email" }],
};

export function formatOffset(m: number): string {
  if (m === 0) return "Immediately";
  if (m % D === 0) return `Day ${m / D}`;
  if (m % 60 === 0) return `${m / 60} hr`;
  return `${m} min`;
}

const toMin = (t: string) => { const [h = 0, m = 0] = t.split(":").map(Number); return h * 60 + m; };
/** Minutes since local midnight in the dealership timezone. */
export function localMinutes(date: Date, tz: string): number {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date);
  return Number(p.find((x) => x.type === "hour")!.value) * 60 + Number(p.find((x) => x.type === "minute")!.value);
}
const inRange = (m: number, a: number, b: number) => (a <= b ? m >= a && m < b : m >= a || m < b);

/** True when a contact attempt is allowed: inside business hours and outside quiet hours, in local time. */
export function isAllowedTime(date: Date, tz: string, h: Hours): boolean {
  const m = localMinutes(date, tz);
  return inRange(m, toMin(h.businessStart), toMin(h.businessEnd)) && !inRange(m, toMin(h.quietStart), toMin(h.quietEnd));
}

/** Next allowed moment at or after `date` (15-minute resolution, DST-safe). */
export function nextAllowed(date: Date, tz: string, h: Hours): Date {
  let t = new Date(Math.ceil(date.getTime() / 60000) * 60000);
  for (let i = 0; i < 4 * 24 * 8; i++) {
    if (isAllowedTime(t, tz, h)) return t;
    t = new Date(t.getTime() + 15 * 60000);
    t.setUTCMinutes(Math.floor(t.getUTCMinutes() / 15) * 15, 0, 0);
  }
  throw new Error("No allowed contact window — check business and quiet hours.");
}

export function planSchedule(start: Date, steps: Step[], tz: string, h: Hours) {
  return steps.map((s, i) => ({ stepIndex: i, channel: s.channel, templateId: s.templateId ?? null, scheduledFor: nextAllowed(new Date(start.getTime() + s.offsetMinutes * 60000), tz, h) }));
}

export type Consent = "granted" | "revoked" | "none";
export type TouchContext = {
  channel: Channel; consent: Consent; hasContact: boolean; templateApproved: boolean;
  enrollmentStatus: "active" | "paused" | "stopped" | "completed"; dealerPaused: boolean;
  customerStatus: string; takenOver: boolean;
  allowedNow: boolean; nextAllowedAt: Date; sentLast7d: number; maxPerWeek: number;
  providerConfigured: boolean; now: Date;
};
export type Decision =
  | { action: "send" }
  | { action: "hold"; reason: "provider_not_configured" }
  | { action: "skip"; reason: string }
  | { action: "wait"; reason: string }
  | { action: "defer"; reason: string; until: Date }
  | { action: "call_task" };

/** Ordered compliance gates. Anything doubtful skips or waits; nothing is ever reported as sent here. */
export function decideTouch(c: TouchContext): Decision {
  if (c.enrollmentStatus === "stopped" || c.enrollmentStatus === "completed") return { action: "skip", reason: "enrollment_stopped" };
  if (c.customerStatus === "sold" || c.customerStatus === "lost") return { action: "skip", reason: `lead_${c.customerStatus}` };
  if (c.takenOver) return { action: "skip", reason: "salesperson_takeover" };
  if (c.consent === "revoked") return { action: "skip", reason: "opted_out" };
  if (c.enrollmentStatus === "paused") return { action: "wait", reason: "lead_paused" };
  if (c.dealerPaused) return { action: "wait", reason: "dealership_paused" };
  if (!c.hasContact) return { action: "skip", reason: `no_${c.channel === "email" ? "email" : "phone"}_on_file` };
  // Phone steps never dial automatically: they become a task for the salesperson.
  if (c.channel === "phone") return { action: "call_task" };
  if (c.consent !== "granted") return { action: "skip", reason: `no_${c.channel}_consent` };
  if (!c.templateApproved) return { action: "skip", reason: "template_not_approved" };
  if (!c.allowedNow) return { action: "defer", reason: "quiet_or_closed_hours", until: c.nextAllowedAt };
  if (c.sentLast7d >= c.maxPerWeek) return { action: "defer", reason: "weekly_limit", until: new Date(c.now.getTime() + D * 60000) };
  if (!c.providerConfigured) return { action: "hold", reason: "provider_not_configured" };
  return { action: "send" };
}

export const MERGE_FIELDS = ["first_name", "vehicle", "dealer_name", "dealer_phone", "rep_name"] as const;
export type Facts = Partial<Record<(typeof MERGE_FIELDS)[number], string | null>>;
const BANNED = /\b(approved|pre-?approved|guarantee[ds]?|apr|0%|interest rate|per month|\/mo|monthly payment|no credit check|bad credit ok)\b/i;

/** Rejects templates with unknown merge fields or financing/payment promises. */
export function validateTemplate(body: string): string[] {
  const errs: string[] = [];
  for (const m of body.matchAll(/\{(\w+)\}/g)) if (!(MERGE_FIELDS as readonly string[]).includes(m[1] ?? "")) errs.push(`Unknown field {${m[1]}}`);
  if (BANNED.test(body)) errs.push("Remove financing, approval or payment claims — Dave can't promise those.");
  return errs;
}

/** Fills only authorized facts; missing facts fall back to neutral words, never invented values. */
export function renderTemplate(body: string, channel: Channel, f: Facts): string {
  const fallback: Record<string, string> = { first_name: "there", vehicle: "vehicle you asked about", dealer_name: "our dealership", dealer_phone: "", rep_name: "our team" };
  let out = body.replace(/\{(\w+)\}/g, (_: string, k: string) => (f as Record<string, string | null | undefined>)[k]?.trim() || fallback[k] || "").replace(/\s+([.,!?])/g, "$1").trim();
  if (channel === "sms" && !/reply stop/i.test(out)) out += " Reply STOP to opt out.";
  if (channel === "email" && !/unsubscribe/i.test(out)) out += "\n\nTo stop these emails, reply UNSUBSCRIBE.";
  return out;
}

export const REASON_LABEL: Record<string, string> = {
  provider_not_configured: "Scheduled — not sent (no provider connected)",
  opted_out: "Customer opted out", customer_replied: "Customer replied — Dave stopped",
  salesperson_takeover: "Salesperson took over", lead_sold: "Lead sold", lead_lost: "Lead closed",
  no_sms_consent: "No text consent on file", no_email_consent: "No email consent on file",
  no_phone_on_file: "No phone on file", no_email_on_file: "No email on file",
  template_not_approved: "Template not approved", quiet_or_closed_hours: "Moved out of quiet/closed hours",
  weekly_limit: "Weekly touch limit reached", lead_paused: "Lead paused", dealership_paused: "Dealership paused",
  enrollment_stopped: "Follow-up stopped", manager_skipped: "Skipped by manager", call_task_created: "Call task given to salesperson",
};
