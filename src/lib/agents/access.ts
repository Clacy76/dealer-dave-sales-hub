import type { AgentId } from "./catalog";
type RoleClient = { rpc: (name: "is_member" | "is_dealer_manager", args: { _user_id: string; _dealership_id: string } | { _u: string; _d: string }) => PromiseLike<{ data: unknown; error: unknown }> };
export async function canUseAgent(client: RoleClient, userId: string, dealershipId: string, agent: AgentId) {
  const member = await client.rpc("is_member", { _user_id: userId, _dealership_id: dealershipId });
  if (member.error || member.data !== true) return false;
  if (agent !== "desk") return true;
  const manager = await client.rpc("is_dealer_manager", { _u: userId, _d: dealershipId });
  return !manager.error && manager.data === true;
}