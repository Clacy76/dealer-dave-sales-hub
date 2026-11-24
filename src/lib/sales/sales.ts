// DealerIQ Sales (internal CRM for DealerIQ's own team). Pure, client-safe helpers.
export const STAGES = [
  { id: "new", label: "New" }, { id: "contacted", label: "Contacted" }, { id: "follow_up", label: "Follow-up" },
  { id: "demo_scheduled", label: "Demo Scheduled" }, { id: "won", label: "Won" }, { id: "lost", label: "Lost" },
] as const;
export type StageId = (typeof STAGES)[number]["id"];
export const stageLabel = (s: string) => STAGES.find((x) => x.id === s)?.label ?? s;

export const CALL_RESULTS = [
  { id: "no_answer", label: "No answer" }, { id: "voicemail", label: "Voicemail" }, { id: "gatekeeper", label: "Gatekeeper" },
  { id: "reached_decision_maker", label: "Reached decision maker" }, { id: "callback", label: "Callback" },
  { id: "demo_booked", label: "Demo booked" }, { id: "not_interested", label: "Not interested" },
] as const;
export const callResultLabel = (s: string | null) => CALL_RESULTS.find((x) => x.id === s)?.label ?? "";

export const APPT_KINDS = [{ id: "demo", label: "Demo" }, { id: "callback", label: "Callback" }, { id: "meeting", label: "Meeting" }] as const;
export const TIMEZONES = ["America/New_York", "America/Chicago", "America/Denver", "America/Phoenix", "America/Los_Angeles", "America/Anchorage", "Pacific/Honolulu"] as const;

export const PURPOSES = [
  { id: "first_outreach", label: "First outreach" }, { id: "post_call", label: "Post-call follow-up" },
  { id: "demo_confirmation", label: "Demo confirmation" }, { id: "other", label: "Other" },
] as const;
export type Purpose = (typeof PURPOSES)[number]["id"];

/** The only product claims D.A.I.V.E. and templates may make about DealerIQ. */
export const PITCH_POINTS = [
  "A salesperson on every car: shoppers scan a car's QR code or open it online and get answers about that exact vehicle.",
  "Available 24/7, including after hours when the showroom is closed.",
  "Shoppers can search by needs and features, not just year, make and model.",
  "Virtual walkarounds of a vehicle from its photos and verified details.",
  "Gives aged inventory attention so older units are presented, not forgotten.",
] as const;

export type ProspectLite = { store_name: string; contact_name: string | null; group_name?: string | null; city?: string | null; state?: string | null };
const first = (n: string | null) => (n ?? "").trim().split(/\s+/)[0] || "there";

export function templateDraft(purpose: Purpose, p: ProspectLite, sender = "[Your name]"): { subject: string; body: string } {
  const hi = `Hi ${first(p.contact_name)},`;
  const sig = `\n\nThanks,\n${sender}\nDealerIQ`;
  switch (purpose) {
    case "first_outreach":
      return { subject: `A salesperson on every car at ${p.store_name}`, body: `${hi}\n\nI work with used-car managers on getting every unit on the lot in front of shoppers, even when nobody is free to walk the lot. DealerIQ puts a salesperson on every car: shoppers scan a QR code or open the car online and get answers about that exact vehicle, 24/7. They can shop by needs and features, take a virtual walkaround, and your aged units get attention instead of sitting.\n\nWould you be open to a short call this week to see if it fits ${p.store_name}?${sig}` };
    case "post_call":
      return { subject: `Following up — DealerIQ for ${p.store_name}`, body: `${hi}\n\nThanks for taking the time to talk today. As a quick recap, DealerIQ gives every car on your lot its own salesperson that answers shoppers 24/7, lets them shop by needs and features, offers virtual walkarounds and helps aged inventory get seen.\n\n[Add what you discussed and the agreed next step.]${sig}` };
    case "demo_confirmation":
      return { subject: `Confirming your DealerIQ demo`, body: `${hi}\n\nConfirming our DealerIQ demo on [date] at [time, timezone]. We'll walk through how a shopper talks to a specific car on your lot, searches by needs and features, and sees a virtual walkaround.\n\nIf the time no longer works, just reply and we'll find another.${sig}` };
    default:
      return { subject: "", body: `${hi}\n\n${sig.trim()}` };
  }
}

export type FollowUpBucket = "overdue" | "today" | "upcoming" | "none";
/** Buckets a follow-up time against "now" in the viewer's local day. */
export function followUpBucket(iso: string | null, now = new Date()): FollowUpBucket {
  if (!iso) return "none";
  const t = new Date(iso);
  const start = new Date(now); start.setHours(0, 0, 0, 0);
  const end = new Date(start); end.setDate(end.getDate() + 1);
  if (t < now && t < start) return "overdue";
  if (t < now) return "overdue";
  if (t < end) return "today";
  return "upcoming";
}

function tzOffsetMs(ts: number, tz: string) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
    .formatToParts(new Date(ts)).filter((p) => p.type !== "literal").map((p) => [p.type, Number(p.value)]));
  return Date.UTC(parts["year"]!, parts["month"]! - 1, parts["day"]!, parts["hour"]!, parts["minute"]!, parts["second"]!) - ts;
}
/** "2026-11-24T14:30" in tz -> ISO UTC. */
export function zonedInputToIso(local: string, tz: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(local);
  if (!m) throw new Error("Invalid date/time");
  const guess = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!);
  let ts = guess - tzOffsetMs(guess, tz);
  ts = guess - tzOffsetMs(ts, tz);
  return new Date(ts).toISOString();
}
/** ISO -> "YYYY-MM-DDTHH:mm" wall time in tz (for editing). */
export function isoToZonedInput(iso: string, tz: string): string {
  const d = new Date(new Date(iso).getTime() + tzOffsetMs(new Date(iso).getTime(), tz));
  return d.toISOString().slice(0, 16);
}
export const fmtInTz = (iso: string, tz: string) =>
  new Date(iso).toLocaleString("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" });
export const telHref = (phone: string | null) => (phone ? `tel:${phone.replace(/[^\d+]/g, "")}` : undefined);
