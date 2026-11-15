import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = readFileSync("docs/remediation/04-dealersync-staged-feed.sql", "utf8");
const php = readFileSync("scripts/cloudways-bridge/dealersync-push.php", "utf8");

describe("isolated feed staging proposal and bridge package", () => {
  it("keeps schema as an unapplied isolated-staging proposal", () => { expect(sql).toContain("PROPOSAL ONLY"); expect(sql).toContain("isolated staging backend"); });
  it("grants every new public table before enabling RLS", () => {
    for (const table of ["feed_delivery_receipts"]) {
      expect(sql.indexOf(`GRANT SELECT ON public.${table}`)).toBeGreaterThan(sql.indexOf(`CREATE TABLE public.${table}`));
      expect(sql.indexOf(`GRANT SELECT ON public.${table}`)).toBeLessThan(sql.indexOf(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY`));
      expect(sql).toContain(`GRANT ALL ON public.${table} TO service_role`);
    }
  });
  it("uses unique delivery and content identities with lease fencing", () => {
    expect(sql).toContain("UNIQUE (source_id, delivery_id)"); expect(sql).toContain("UNIQUE (source_id, content_sha256)");
    expect(sql).toContain("lease_token IS DISTINCT FROM _lease_token"); expect(sql).toContain("FOR UPDATE");
  });
  it("preserves installed inactive mapping save and restricts activation to service role", () => {
    expect(sql).not.toMatch(/CREATE(?: OR REPLACE)? FUNCTION public\.save_feed_source_activation/);
    expect(sql).not.toMatch(/CREATE TABLE public\.feed_source_activation/);
    expect(sql).toContain("REVOKE ALL ON FUNCTION public.set_feed_source_activation_active");
  });
  it("does not delete, archive, sell or mutate photos and relationships", () => {
    expect(sql).not.toMatch(/DELETE\s+FROM\s+public\.vehicles/i);
    expect(sql).not.toMatch(/status\s*=\s*'sold'/i);
    expect(sql).not.toMatch(/vehicle_photos|conversations|leads|public_token/i);
    expect(sql).toContain("missing_since for review");
  });
  it("keeps CSV/XML activation and object paths bound to each source format", () => {
    expect(sql).toContain("s.format NOT IN ('csv','xml')");
    expect(sql).toContain("s.format<>a.format"); expect(sql).toContain("||'.'||a.format");
  });
  it("bridge opens the source read-only and signs exact bytes", () => {
    expect(php).toContain("fopen($path, 'rb')"); expect(php).not.toMatch(/fopen\(\$path,\s*['"][waxc]/);
    expect(php).toContain("hash_hmac('sha256', $timestamp . '.' . $body, $secret)");
    expect(php).toContain("X-DealerIQ-Source-Modified:");
    expect(php).toContain("CURLOPT_FOLLOWLOCATION => false"); expect(php).toContain("CURLOPT_SSL_VERIFYPEER => true");
  });
  it("bridge never logs or exposes its secret and never touches other applications", () => {
    expect(php).not.toMatch(/(?:echo|print_r|var_dump|fwrite\([^)]*)\s*\(?[^;]*\$config\['secret'\]/);
    expect(php).not.toMatch(/Storm|QXO|SRS|ABC|unlink\(\$config\['sourcePath'\]|rename\(\$config\['sourcePath'\]/);
  });
});
