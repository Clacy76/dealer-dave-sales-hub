export type TaskOutcome = { status: "sent" | "failed" | "skipped"; reason: string };

/** A call task is complete only after storage confirms it, never after a failed insert. */
export async function createCallTask(assigned: boolean, insert: () => PromiseLike<{ error: unknown }>): Promise<TaskOutcome> {
  if (!assigned) return { status: "skipped", reason: "no_salesperson_assigned" };
  try {
    const { error } = await insert();
    return error ? { status: "failed", reason: "call_task_creation_failed" } : { status: "sent", reason: "call_task_created" };
  } catch { return { status: "failed", reason: "call_task_creation_failed" }; }
}