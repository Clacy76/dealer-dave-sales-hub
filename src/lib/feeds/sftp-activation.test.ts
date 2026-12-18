import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LIVE_FEED_INGESTION_ENABLED } from "../release-gates";

const sql = readFileSync("drizzle/migrations/0149_sftp_platform_admin_approval.sql", "utf8");

describe("SFTP feed activation", () => {
  it("lets approved feeds import now that the owner has enabled live ingestion", () => {
    expect(LIVE_FEED_INGESTION_ENABLED).toBe(true);
  });

  it("no longer refuses SFTP approval outright", () => {
    expect(sql).not.toMatch(/RAISE EXCEPTION 'SFTP delivery is not available yet'/);
  });

  it("requires a saved password and one successful read-only test before an SFTP feed goes live", () => {
    expect(sql).toContain("Save the SFTP password before approval");
    expect(sql).toContain("Run a successful SFTP connection test before approval");
    expect(sql).toContain("feed.sftp_preview_completed");
  });

  it("keeps approval limited to owners and two-step-verified platform administrators, submission-first, and audited", () => {
    expect(sql).toContain("Only the dealership owner or a two-step-verified platform administrator can approve a feed");
    expect(sql).toContain("public.has_role(auth.uid(), 'platform_admin') AND (auth.jwt() ->> 'aal') = 'aal2'");
    expect(sql).toContain("Submit the feed for approval first");
    expect(sql).toContain("'feed.approved'");
  });

  it("still requires a successful test preview for HTTPS feeds", () => {
    expect(sql).toContain("Run a successful test preview before approval");
  });
});
