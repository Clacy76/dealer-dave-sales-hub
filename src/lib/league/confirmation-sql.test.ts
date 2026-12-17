import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = readFileSync("drizzle/migrations/0146_league_manager_confirmation.sql", "utf8");

describe("league manager confirmation", () => {
  it("scores a sale or arrival only once it is confirmed", () => {
    expect(sql).toContain("c.status = 'sold' AND c.sale_confirmed_at IS NOT NULL");
    expect(sql).toContain("status = 'completed' AND ok IS NOT NULL");
  });
  it("never lets the rep confirm their own play and audits each confirmation", () => {
    expect(sql).toContain("me IS DISTINCT FROM NEW.assigned_to AND public.is_dealer_manager(me, NEW.dealership_id)");
    expect(sql).toContain("You cannot confirm your own sale or appointment");
    expect(sql).toContain("'league.' || _kind || '_confirmed'");
    expect(sql).toContain("REVOKE ALL ON FUNCTION public.league_confirm(text, uuid) FROM PUBLIC, anon");
  });
});
