// Rule-based next step for the Customer & Vehicle Spotlight. Pure and tested; no AI involved.
export type SpotlightFacts = {
  handoffStatus: string | null; handoffClaimedByMe: boolean;
  hasUpcomingAppointment: boolean; overdueTask: string | null; openTask: string | null;
  dealStatus: string | null; hasVehicle: boolean; hasContact: boolean;
};
export function nextAction(f: SpotlightFacts): { key: string; text: string } {
  if (f.handoffStatus === "requested") return { key: "accept_handoff", text: "Accept the D.A.I.V.E. handoff — the customer is waiting for a person." };
  if (f.handoffStatus === "claimed" && f.handoffClaimedByMe) return { key: "ack_handoff", text: "Acknowledge the handoff and reply to the customer." };
  if (f.overdueTask) return { key: "overdue_task", text: `Overdue follow-up: ${f.overdueTask}` };
  if (f.dealStatus === "pending_approval") return { key: "deal_pending", text: "Deal is waiting on manager approval — check in with your manager." };
  if (f.dealStatus === "approved") return { key: "deal_approved", text: "Deal approved — move the customer to F&I." };
  if (!f.hasContact) return { key: "get_contact", text: "Get a phone number or email so you can follow up." };
  if (!f.hasVehicle) return { key: "pick_vehicle", text: "Find out which vehicle they want and link it to the lead." };
  if (!f.hasUpcomingAppointment) return { key: "schedule", text: "Schedule a test drive." };
  if (f.openTask) return { key: "open_task", text: `Next follow-up: ${f.openTask}` };
  return { key: "check_in", text: "Check in before the appointment and confirm the vehicle is ready." };
}
