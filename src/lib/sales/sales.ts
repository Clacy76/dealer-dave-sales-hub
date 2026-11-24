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

/** Internal-only call playbook (DealerIQ Calling Bible — Used Cars). Never shown to prospects or put in drafts verbatim. */
export const CALL_PLAYBOOK = [
  "Get the right person: the owner at an independent store; the used-car director or manager at a franchise store.",
  "Give one hook only: a salesperson at every used car, helping shoppers choose based on their needs, available after hours.",
  "Ask one discovery question, then tie the QR addendum / interactive guided virtual walkaround to the problem they named.",
  "If off-brand product knowledge or aged units come up, ask for 2–3 stock numbers so Curtis can demonstrate on their own cars.",
  "Objections: answer once, briefly, then return to the next step.",
  "Default next step: book Curtis for a 15-minute visit — capture exact branch/rooftop, contact, pain point and stock numbers.",
  "Direct signup only for a single independent store when the person has authority AND offer terms are approved; otherwise do not discuss signup terms.",
  "Franchise or group pricing always goes to Curtis.",
  "Never assume a promotion, price, guaranteed results, an integration, or that an email has an attachment.",
] as const;
export const SAMPLE_SHOWROOM_URL = "https://newlook.dealeriq.co/try";

export type ProspectLite = { store_name: string; contact_name: string | null; group_name?: string | null; city?: string | null; state?: string | null };
const first = (n: string | null) => (n ?? "").trim().split(/\s+/)[0] || "there";
const sampleLine = `If it helps, here is a sample showroom (demo data, not your inventory): ${SAMPLE_SHOWROOM_URL}`;

export function templateDraft(purpose: Purpose, p: ProspectLite, sender = "[Your name]"): { subject: string; body: string } {
  const hi = `Hi ${first(p.contact_name)},`;
  const sig = `\n\nThanks,\n${sender}\nDealerIQ`;
  switch (purpose) {
    case "first_outreach":
      return { subject: `A salesperson at every used car — ${p.store_name}`, body: `${hi}\n\nDealerIQ puts a salesperson at every used car on your lot: shoppers scan the QR addendum or open the car online and get help choosing based on their needs, including after hours, with an interactive guided virtual walkaround of that exact vehicle.\n\nWould a 15-minute visit with Curtis work? If you send 2–3 stock numbers (older units or off-brand trades are ideal), he'll show it on your own cars.\n\n${sampleLine}\n[Optional, only if you have it to share: I can send our one-page flyer.]${sig}` };
    case "post_call":
      return { subject: `Following up — DealerIQ for ${p.store_name}`, body: `${hi}\n\nThanks for your time today. You mentioned [pain point]. That is where the QR addendum and guided virtual walkaround help: every used car gets a salesperson that helps shoppers choose based on their needs, even after hours.\n\nNext step: a 15-minute visit with Curtis at [branch] on [date/time]. If you can send 2–3 stock numbers, he'll demonstrate on those units.\n\n${sampleLine}${sig}` };
    case "demo_confirmation":
      return { subject: `Confirming your 15-minute DealerIQ visit`, body: `${hi}\n\nConfirming your 15-minute visit with Curtis on [date] at [time, timezone] at [branch/address]. He'll show the QR addendum and guided virtual walkaround on the stock numbers you shared: [stock numbers].\n\nIf the time no longer works, just reply and we'll find another.${sig}` };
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
