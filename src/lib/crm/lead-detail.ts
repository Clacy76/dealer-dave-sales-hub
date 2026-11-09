// Pure rules for the lead detail page: road-to-sale milestones and the single next action. Tested.
export type LeadFacts = {
  status: string; hasContact: boolean; hasVehicle: boolean; hasConversation: boolean;
  handoff: "requested" | "claimed_by_me_unacked" | null; nextAppointmentAt: string | null; hadAppointment: boolean;
  dealStatus: string | null; paperworkSigned: boolean;
};
export type Milestone = { id: string; label: string; done: boolean };
export function milestones(f: LeadFacts): Milestone[] {
  const sold = f.status === "sold";
  return [
    { id: "lead", label: "Lead captured", done: true },
    { id: "contact", label: "Contact info", done: f.hasContact },
    { id: "vehicle", label: "Vehicle chosen", done: f.hasVehicle },
    { id: "talk", label: "Conversation", done: f.hasConversation },
    { id: "appt", label: "Test drive / visit", done: f.hadAppointment || !!f.dealStatus || sold },
    { id: "deal", label: "Deal started", done: !!f.dealStatus || sold },
    { id: "paper", label: "Paperwork signed", done: f.paperworkSigned || sold },
    { id: "sold", label: "Sold", done: sold },
  ];
}
export const progress = (m: Milestone[]) => Math.round((m.filter((x) => x.done).length / m.length) * 100);

export type NextStep = { id: string; label: string; urgent: boolean };
export function nextStep(f: LeadFacts, now: number): NextStep | null {
  if (f.status === "lost") return null;
  if (f.handoff === "requested") return { id: "claim", label: "Customer asked for a person — claim the handoff", urgent: true };
  if (f.handoff === "claimed_by_me_unacked") return { id: "ack", label: "Acknowledge the handoff and reply", urgent: false };
  if (f.status === "sold") return null;
  if (f.nextAppointmentAt && new Date(f.nextAppointmentAt).getTime() - now < 24 * 3600_000) return { id: "appt", label: "Prepare for today's appointment", urgent: false };
  if (!f.hasContact) return { id: "contact", label: "Get a phone number or email (with consent)", urgent: false };
  if (!f.hasVehicle) return { id: "vehicle", label: "Find the right vehicle", urgent: false };
  if (f.dealStatus) return { id: "deal", label: "Continue the deal", urgent: false };
  if (!f.nextAppointmentAt) return { id: "book", label: "Invite them for a test drive", urgent: false };
  return { id: "reply", label: "Follow up in the conversation", urgent: false };
}
