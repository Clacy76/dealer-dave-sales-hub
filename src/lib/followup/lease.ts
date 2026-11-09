/** RPC boundary for the staged SQL contract. No in-memory lock can reserve durable work. */
type RpcResult = { data: unknown; error: { message: string } | null };
export type LeaseClient = { rpc: (name: string, args: Record<string, unknown>) => PromiseLike<RpcResult> };
export type ClaimedTouch = { id: string; claim_token: string; channel: string; lease_expires_at: string };
export async function claimTouches(client: LeaseClient, dealer: string): Promise<ClaimedTouch[]> {
  const result = await client.rpc("followup_claim", { _dealer: dealer, _limit: 20, _lease_seconds: 300 });
  if (result.error) throw new Error("Exclusive follow-up claim unavailable; no touches processed.");
  if (!Array.isArray(result.data)) throw new Error("Invalid claim response; no touches processed.");
  return result.data as ClaimedTouch[];
}
export async function finishTouch(client: LeaseClient, touch: ClaimedTouch, status: "held" | "failed", reason: string) {
  const result = await client.rpc("followup_finish", { _touch: touch.id, _claim: touch.claim_token, _status: status, _reason: reason });
  if (result.error || result.data !== true) throw new Error("Follow-up lease lost; result not committed.");
}