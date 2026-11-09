import { describe, expect, it, vi } from "vitest";
import { createCallTask } from "./call-task";

describe("follow-up TASK confirmation", () => {
  it("never reports a failed task insertion as sent", async () => {
    expect(await createCallTask(true, async () => ({ error: new Error("denied") }))).toEqual({ status: "failed", reason: "call_task_creation_failed" });
  });
  it("reports created only after a successful insert", async () => {
    expect(await createCallTask(true, async () => ({ error: null }))).toEqual({ status: "sent", reason: "call_task_created" });
  });
  it("does not insert an unassigned call task", async () => {
    const insert = vi.fn();
    expect(await createCallTask(false, insert)).toEqual({ status: "skipped", reason: "no_salesperson_assigned" });
    expect(insert).not.toHaveBeenCalled();
  });
});