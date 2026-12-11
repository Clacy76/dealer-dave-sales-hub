import { isDealerManager } from "@/lib/team/roles";

/** Presentation eligibility only; the existing RPC verifies current dealer authority. */
export async function prepareTeamCards(
  roles: readonly string[],
  prepare: () => PromiseLike<{ error: { message: string } | null }>,
) {
  if (!isDealerManager(roles)) return false;
  const { error } = await prepare();
  if (error) throw new Error(error.message);
  return true;
}