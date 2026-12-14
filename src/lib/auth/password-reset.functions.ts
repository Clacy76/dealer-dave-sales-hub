import { createServerFn } from "@tanstack/react-start";
import { passwordResetSchema } from "./password-reset";
import { sendStaffPasswordReset } from "./password-reset.server";

/** Public Forgot password: always answers the same way so it never reveals accounts or recovery emails. */
export const requestPasswordReset = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => passwordResetSchema.parse(input))
  .handler(async ({ data }) => {
    try { await sendStaffPasswordReset(data.email, data.origin, data.next); }
    catch (e) { console.error("password reset failed", e instanceof Error ? e.name : "unknown"); }
    return { ok: true as const };
  });
