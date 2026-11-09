/** Real paperwork states (mirrors deal_paperwork_transition). Actions here are only what a TEST item may rehearse. */
export type Doc = { id: string; kind: "credit_application" | "contract"; title: string; status: string; sandbox: boolean; vault_status: string; signing_mode: string | null; updated_at: string };

export const CREDIT_LABEL: Record<string, string> = { not_sent: "Not sent", invited: "Invited", in_progress: "In progress", completed: "Completed via provider" };
export const CONTRACT_LABEL: Record<string, string> = { draft: "Draft", approved: "Approved", sent: "Sent", viewed: "Viewed", signed: "Signed", declined: "Declined", expired: "Expired" };
export const VAULT_LABEL: Record<string, string> = { not_offered: "Not offered", offered: "Offered", accepted: "Customer accepted", declined: "Customer declined", deposited: "Deposited" };

export type Action = { action: string; label: string; mode?: "in_store" | "remote_link"; managerOnly?: boolean };

export function nextActions(d: Pick<Doc, "kind" | "status" | "sandbox" | "vault_status">): Action[] {
  if (d.kind === "contract" && d.status === "draft") return [{ action: "approve", label: "Approve contract", managerOnly: true }];
  if (!d.sandbox) return [];
  if (d.kind === "credit_application") {
    return ({ not_sent: [{ action: "sim_invite", label: "Simulate invitation" }], invited: [{ action: "sim_start", label: "Simulate customer starts" }], in_progress: [{ action: "sim_complete", label: "Simulate provider completes" }] } as Record<string, Action[]>)[d.status] ?? [];
  }
  if (d.status === "approved") return [
    { action: "sim_send", label: "Simulate in-store signing", mode: "in_store", managerOnly: true },
    { action: "sim_send", label: "Simulate secure email link", mode: "remote_link", managerOnly: true }];
  if (d.status === "sent" || d.status === "viewed") return [
    ...(d.status === "sent" ? [{ action: "sim_view", label: "Simulate viewed" }] : []),
    { action: "sim_sign", label: "Simulate signed" }, { action: "sim_decline", label: "Simulate declined" }, { action: "sim_expire", label: "Simulate expired" }];
  if (d.status === "signed") return ({ not_offered: [{ action: "vault_offer", label: "Offer HarborShield vault" }], offered: [{ action: "vault_accept", label: "Simulate customer accepts" }, { action: "vault_decline", label: "Simulate customer declines" }], accepted: [{ action: "vault_deposit", label: "Simulate deposit" }] } as Record<string, Action[]>)[d.vault_status] ?? [];
  return [];
}
