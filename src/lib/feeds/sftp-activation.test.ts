import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LIVE_FEED_INGESTION_ENABLED } from "../release-gates";

const sql = readFileSync("drizzle/migrations/0150_sftp_manager_direct_activation.sql", "utf8");

describe("SFTP feed activation", () => {
  it("lets approved feeds import now that the owner has enabled live ingestion", () => {
    expect(LIVE_FEED_INGESTION_ENABLED).toBe(true);
  });

  it("no longer refuses SFTP approval outright", () => {
    expect(sql).not.toMatch(/RAISE EXCEPTION 'SFTP delivery is not available yet'/);
  });

  it("requires a saved password and one successful read-only test before an SFTP feed goes live", () => {
    expect(sql).toContain("Save the SFTP password before activation");
    expect(sql).toContain("Run a successful SFTP connection test before activation");
    expect(sql).toContain("feed.sftp_preview_completed");
  });

  it("lets SFTP managers activate directly while retaining MFA, audit and non-SFTP owner approval", () => {
    expect(sql).toContain("Only the dealership owner or a two-step-verified platform administrator can approve a feed");
    expect(sql).toContain("public.is_dealer_manager(auth.uid(), s.dealership_id)");
    expect(sql).toContain("coalesce(auth.jwt()->>'aal','aal1') = 'aal2'");
    const sftp = sql.split("IF s.transport = 'sftp' THEN")[1]?.split("ELSE")[0];
    expect(sftp).not.toContain("pending_approval");
    expect(sftp).toContain("Save a VIN or stock-number mapping");
    expect(sql).toContain("Submit the feed for approval first");
    expect(sql).toContain("'feed.approved'");
  });

  it("still requires a successful test preview for HTTPS feeds", () => {
    expect(sql).toContain("Run a successful test preview before approval");
  });
});
