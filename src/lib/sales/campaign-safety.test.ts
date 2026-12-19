import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = ["0151_sales_partners_campaigns.sql", "0153_sales_partners_campaigns_grants.sql", "0154_sales_campaign_recipient_change_guard.sql", "0156_sales_campaign_monotonic_audience.sql"].map((f) => readFileSync(`drizzle/migrations/${f}`, "utf8")).join("\n");
const fn = (name: string) => { const start = Math.max(sql.lastIndexOf(`CREATE FUNCTION public.${name}(`), sql.lastIndexOf(`CREATE OR REPLACE FUNCTION public.${name}(`)); return sql.slice(start, sql.indexOf("END $$;", start)); };

describe("campaign database safeguards", () => {
  it("can only ever record simulation messages, one per person per step", () => {
    expect(sql).toContain("mode text NOT NULL DEFAULT 'simulation' CHECK (mode = 'simulation')");
    expect(sql).toContain("status text NOT NULL DEFAULT 'simulated' CHECK (status = 'simulated')");
    expect(sql).toContain("UNIQUE (campaign_id, step, email_key)");
    expect(sql).not.toMatch(/http_post|net\.http|pg_net|cron\.schedule/i);
  });
  it("requires manager approval of the exact message and audience before a simulated send", () => {
    expect(fn("diq_sales_campaign_approve")).toContain("IF NOT public.diq_sales_is_manager(_uid) THEN RAISE EXCEPTION");
    expect(fn("diq_sales_campaign_dispatch_sim")).toContain("c.status <> 'approved' OR c.approved_content_version IS DISTINCT FROM c.content_version OR c.approved_audience_version IS DISTINCT FROM c.audience_version");
    expect(fn("diq_sales_campaign_dispatch_sim")).toContain("least(c.batch_cap, 100)");
  });
  it("cancels approval on any content edit and keeps status out of direct writes", () => {
    expect(fn("diq_sales_campaign_guard")).toContain("IF OLD.status IN ('in_review','approved') THEN");
    expect(sql).toMatch(/REVOKE ALL ON public\.diq_sales_partners[\s\S]*FROM PUBLIC, anon, authenticated;/);
    const update = /GRANT UPDATE \(([^)]*)\) ON public\.diq_sales_campaigns TO authenticated;/.exec(sql)?.[1] ?? "status";
    expect(update).not.toMatch(/status|approved|version|owner_id/);
  });
  it("recipient edits cancel approval and require a new audience", () => {
    expect(fn("diq_sales_campaign_contact_changed")).toContain("status='draft',audience_version=audience_version+1");
    expect(fn("diq_sales_campaign_contact_changed")).toContain("'recipient_changed'");
  });
  it("re-checks the shared do-not-email list at approval and at dispatch", () => {
    expect(fn("diq_sales_campaign_approve")).toContain("public.diq_sales_contact_holds(ct)");
    expect(fn("diq_sales_campaign_dispatch_sim")).toContain("public.diq_sales_contact_holds(ct)");
    expect(fn("diq_sales_contact_holds")).toContain("public.diq_sales_suppressions");
  });
});
