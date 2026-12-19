// DealerIQ Sales campaigns. Pure, client-safe helpers. Nothing in this file can send email.

export const CAMPAIGN_STATUS: Record<string, string> = {
  draft: "Draft", in_review: "Waiting for manager review", approved: "Approved for simulation", stopped: "Stopped",
};

export const HOLD_REASONS: Record<string, string> = {
  missing_email: "No work email",
  missing_source: "Contact source not recorded",
  missing_permission: "Permission basis not recorded",
  eligibility_unreviewed: "Eligibility not reviewed",
  not_eligible: "Reviewed: do not email",
  country_unknown: "Country unknown",
  country_unreviewed: "Outside the US: jurisdiction not reviewed",
  do_not_contact: "Marked do not contact",
  suppressed_opt_out: "Opted out (shared list)",
  suppressed_bounce: "Bounced before (shared list)",
  suppressed_do_not_contact: "On the shared do-not-email list",
  suppressed_manual: "On the shared do-not-email list",
  duplicate: "Duplicate of another person in this audience",
  prior_outcome: "Already replied, bounced, opted out or booked a meeting",
  contact_changed: "Contact changed or was removed after the audience was built",
};
export const holdLabel = (id: string) => HOLD_REASONS[id] ?? id;

export const MERGE_FIELDS = ["first_name", "full_name", "company", "sender_name", "postal_address", "unsubscribe"] as const;
export type MergeRecord = { full_name: string; company: string };
export type SenderInfo = { sender_name: string; postal_address: string };
/** Shown in previews only; a real unsubscribe link exists only once an email provider is activated. */
export const UNSUBSCRIBE_PLACEHOLDER = "[Unsubscribe link: added by the email provider once one is activated]";

/** Fictional records for previews. Never real people or companies. */
export const SAMPLE_RECORDS: readonly MergeRecord[] = [
  { full_name: "Jordan Sample", company: "Example Dealer Software (fictional)" },
  { full_name: "Riley Placeholder", company: "Sample Warranty Group (fictional)" },
  { full_name: "", company: "Demo Finance Co. (fictional)" },
];

export function renderMerge(template: string, r: MergeRecord, s: SenderInfo): { text: string; unknown: string[] } {
  const unknown: string[] = [];
  const values: Record<string, string> = {
    first_name: r.full_name.trim().split(/\s+/)[0] || "there", full_name: r.full_name.trim() || "there", company: r.company.trim() || "your company",
    sender_name: s.sender_name.trim() || "[Sender name]", postal_address: s.postal_address.trim() || "[Business postal address]", unsubscribe: UNSUBSCRIBE_PLACEHOLDER,
  };
  const text = template.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (whole, key: string) => {
    const v = values[key.toLowerCase()];
    if (v === undefined) { if (!unknown.includes(key)) unknown.push(key); return whole; }
    return v;
  });
  return { text, unknown };
}

export type CampaignContent = { subject: string; body: string; followup_subject: string; followup_body: string; sender_name: string; sender_email: string; reply_to: string; postal_address: string };
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
/** What must be true before a draft can go to a manager. The database enforces the same list. */
export function reviewBlockers(c: CampaignContent, audience: { version: number; ready: number }): string[] {
  const out: string[] = [];
  if (!c.subject.trim()) out.push("Add a subject.");
  if (!c.body.trim()) out.push("Add the message.");
  if (!c.sender_name.trim()) out.push("Add the exact sender name.");
  if (!EMAIL.test(c.sender_email.trim())) out.push("Add the exact sender email.");
  if (!EMAIL.test(c.reply_to.trim())) out.push("Add the reply-to address.");
  if (!c.postal_address.trim()) out.push("Add the business postal address.");
  if (c.body.trim() && !c.body.includes("{{unsubscribe}}")) out.push("The message needs the {{unsubscribe}} line.");
  if (c.followup_body.trim() && !c.followup_body.includes("{{unsubscribe}}")) out.push("The follow-up needs the {{unsubscribe}} line.");
  const unknown = [...renderMerge(`${c.subject}\n${c.body}\n${c.followup_subject}\n${c.followup_body}`, SAMPLE_RECORDS[0]!, c).unknown];
  if (unknown.length) out.push(`Unknown merge fields: ${unknown.map((u) => `{{${u}}}`).join(", ")}.`);
  if (audience.version === 0) out.push("Build the audience.");
  else if (audience.ready === 0) out.push("No one in the audience is cleared to email yet.");
  return out;
}

export type Segment = { categories?: string[]; regions?: string[]; stages?: string[]; size_tiers?: string[]; owner?: string };
export function parseSegment(raw: unknown): Segment {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const list = (k: string) => (Array.isArray(o[k]) ? (o[k] as unknown[]).filter((x): x is string => typeof x === "string") : []);
  const owner = typeof o["owner"] === "string" ? o["owner"] : "mine";
  return { categories: list("categories"), regions: list("regions"), stages: list("stages"), size_tiers: list("size_tiers"), owner };
}

const FOOTER = "\n\n{{sender_name}}\nDealerIQ\n{{postal_address}}\n\nYou are receiving this one-to-one business note because of your role at {{company}}. {{unsubscribe}}";
const FOLLOW = "Hi {{first_name}},\n\nFollowing up on my note about DealerIQ and {{company}}. If a short call is not useful right now, just say so and I will not write again.";

/** Starting points only. Each is an introduction; none claims an existing relationship, an integration or results. */
export const CAMPAIGN_TEMPLATES = [
  { id: "crm_dms", label: "Smaller CRM / DMS companies", segment: { categories: ["crm", "dms"] } as Segment,
    subject: "You handle the inside. DealerIQ extends customer-facing sales.",
    body: `Hi {{first_name}},\n\nI work on partnerships at DealerIQ. {{company}} handles what happens inside the dealership. DealerIQ works on the customer-facing side: a shopper scans a car's QR code or opens it online and gets answers about that exact vehicle, including after hours.\n\nWe are not a CRM or DMS and do not want to replace one. I would like to explore whether a consented shopper handoff into your system would be useful to your dealers.\n\nWould a 20-minute introduction be worth your time?${FOOTER}`,
    followup_subject: "Re: DealerIQ and {{company}}", followup_body: `${FOLLOW}${FOOTER}` },
  { id: "warranty_fi", label: "Independent warranty / F&I", segment: { categories: ["warranty", "fi"] } as Segment,
    subject: "An introduction from DealerIQ",
    body: `Hi {{first_name}},\n\nI work on partnerships at DealerIQ. We help dealership shoppers get answers about a specific vehicle before and after they visit, by scanning the car's QR code or opening it online.\n\nOne topic worth exploring is how shoppers could learn about protection options earlier, with the dealer staying in control of the conversation. I would like to learn how {{company}} works with dealers and whether an introduction makes sense. DealerIQ does not sell or underwrite protection products.\n\nWould a 20-minute introduction be worth your time?${FOOTER}`,
    followup_subject: "Re: An introduction from DealerIQ", followup_body: `${FOLLOW}${FOOTER}` },
  { id: "finance_floorplan", label: "Finance / lenders and floorplan", segment: { categories: ["lender", "floorplan"] } as Segment,
    subject: "Authorized handoff and retention, from DealerIQ",
    body: `Hi {{first_name}},\n\nI work on partnerships at DealerIQ. We help dealership shoppers get answers about a specific vehicle by scanning the car's QR code or opening it online.\n\nTo be clear about what we are not: DealerIQ is not a lender, does not make credit decisions and has no access to credit data. Where a shopper asks and consents, we hand them to the dealer, and the dealer handles financing through its own approved channels.\n\nI would like to explore whether an authorized handoff and dealer-retention conversation would be useful for {{company}}. Would a 20-minute introduction be worth your time?${FOOTER}`,
    followup_subject: "Re: DealerIQ and {{company}}", followup_body: `${FOLLOW}${FOOTER}` },
] as const;

// ---------- Organization email provider (integration-ready; none is connected) ----------
export type ProviderStatus = {
  mode: "simulation"; providerId: "simulation"; providerLabel: string; liveReady: false;
  /** Everything that must be true, and separately activated, before any real email could leave. */
  blockers: string[];
};
/** Hard switch. Stays false until a real provider is connected, verified and explicitly activated as its own step. */
export const LIVE_CAMPAIGN_SENDING_ENABLED = false as const;
export const LIVE_SEND_BLOCKERS: readonly string[] = [
  "No organization email provider is connected for Sales campaigns.",
  "No verified sender domain is set up for campaign mail.",
  "No working unsubscribe link and automatic opt-out handling exists yet.",
  "Sending to anyone outside the US needs a jurisdiction review first.",
  "Turning on live sending is a separate, explicit activation step that has not been done.",
];
export const providerStatus = (): ProviderStatus => ({
  mode: "simulation", providerId: "simulation", providerLabel: "Simulation only (no email provider connected)", liveReady: false, blockers: [...LIVE_SEND_BLOCKERS],
});

export const EVENT_LABELS: Record<string, string> = {
  created: "Draft created", content_edited: "Message or settings edited", audience_built: "Audience built", submitted: "Sent for manager review", approved: "Approved by a manager",
  approval_invalidated: "Approval cancelled by a change", returned: "Returned to draft by a manager", dispatch_simulated: "Simulated send (no email left the system)",
  outcome_reply: "Reply recorded", outcome_meeting: "Meeting recorded", outcome_bounce: "Bounce recorded", outcome_opt_out: "Opt-out recorded",
  live_send_blocked: "Live send refused", stopped: "Campaign stopped",
};
