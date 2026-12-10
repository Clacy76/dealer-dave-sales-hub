import { agentsForRoles, type AgentId } from "./catalog";
import { isDealerManager } from "@/lib/team/roles";

export type TeamTool = { id: string; name: string; role: string; detail: string; status: "Ready" | "Needs setup" | "Disabled" | "Coming soon"; agent?: AgentId; destination?: "dave" | "marketing" | "follow-up" };
export const canManageTeam = (roles: string[]) => isDealerManager(roles);
export const dashboardTeam = (roles: string[]) => teamForRoles(roles).filter(a => a.status !== "Disabled" && a.status !== "Coming soon");
export function teamForRoles(roles: string[]): TeamTool[] {
  if (!roles.length) return [];
  const manager = canManageTeam(roles);
  return [
    ...(manager ? [{ id: "dave", name: "D.A.I.V.E.", role: "Flagship sales agent", detail: "Persona, inventory Q&A and road-to-sale test studio. Public launch remains paused.", status: "Needs setup" as const, destination: "dave" as const }] : []),
    ...agentsForRoles(roles).map(a => ({ id: a.id, name: a.name, role: a.title, detail: a.blurb + " Human confirmation before actions.", status: "Ready" as const, agent: a.id })),
    { id: "marketing", name: "Dealer Marketing", role: "Marketing drafts", detail: "Draft copy and approval workflow. Connected-channel publishing is not live.", status: "Ready", destination: "marketing" },
    ...(manager ? [{ id: "follow-up", name: "D.A.I.V.E. Follow-Up", role: "Cadences & queue", detail: "Review consent and follow-up plans. Automated dispatch is safety-disabled.", status: "Disabled" as const, destination: "follow-up" as const }] : []),
  ];
}