import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
// Opt-in only: builds a throwaway PostgreSQL under /tmp/support-pg, never the application database.
const enabled = process.env["SUPPORT_SQL_TEST"] === "1";
describe.skipIf(!enabled)("isolated support ticket database authorization", () => {
  it("enforces membership, reporter-only reads, staff two-step, alert fan-out, per-user read state and no direct writes", () => {
    const output = execFileSync("bash", ["tests/sql/support_local_test.sh"], { encoding: "utf8" });
    expect(output).toContain("SUPPORT TICKET AUTHORIZATION PASSED");
  }, 120_000);
});
