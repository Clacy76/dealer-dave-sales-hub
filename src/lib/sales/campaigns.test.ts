import { describe, expect, it } from "vitest";
import { CAMPAIGN_TEMPLATES, LIVE_CAMPAIGN_SENDING_ENABLED, SAMPLE_RECORDS, parseSegment, providerStatus, renderMerge, reviewBlockers } from "./campaigns";

const sender = { sender_name: "Pat Example", postal_address: "1 Example Way, Dallas, TX" };
const content = { subject: "Hello {{company}}", body: "Hi {{first_name}}\n{{unsubscribe}}", followup_subject: "", followup_body: "", sender_name: "Pat Example", sender_email: "pat@example.com", reply_to: "pat@example.com", postal_address: "1 Example Way" };

describe("campaign merge preview", () => {
  it("fills known fields, falls back for a missing name and reports unknown fields", () => {
    expect(renderMerge("Hi {{first_name}} at {{ company }}", { full_name: "Jordan Sample", company: "Acme" }, sender).text).toBe("Hi Jordan at Acme");
    expect(renderMerge("Hi {{first_name}}", { full_name: "", company: "Acme" }, sender).text).toBe("Hi there");
    expect(renderMerge("{{nickname}} {{company}}", SAMPLE_RECORDS[0]!, sender)).toMatchObject({ unknown: ["nickname"] });
  });
  it("previews only against fictional records", () => {
    for (const r of SAMPLE_RECORDS) expect(r.company).toMatch(/fictional/);
  });
});

describe("campaign review rules", () => {
  it("passes a complete draft with a cleared audience", () => { expect(reviewBlockers(content, { version: 1, ready: 2 })).toEqual([]); });
  it("blocks missing sender, address, unsubscribe line and audience", () => {
    expect(reviewBlockers({ ...content, sender_email: "nope", postal_address: "", body: "Hi" }, { version: 0, ready: 0 })).toEqual(
      ["Add the exact sender email.", "Add the business postal address.", "The message needs the {{unsubscribe}} line.", "Build the audience."]);
    expect(reviewBlockers({ ...content, followup_body: "Again" }, { version: 2, ready: 0 })).toEqual(["The follow-up needs the {{unsubscribe}} line.", "No one in the audience is cleared to email yet."]);
  });
  it("starter templates are complete introductions with an unsubscribe line and no credit-data claim", () => {
    for (const t of CAMPAIGN_TEMPLATES) {
      expect(t.body).toContain("{{unsubscribe}}"); expect(t.followup_body).toContain("{{unsubscribe}}");
      expect(renderMerge(`${t.subject}${t.body}${t.followup_body}`, SAMPLE_RECORDS[0]!, sender).unknown).toEqual([]);
    }
    expect(CAMPAIGN_TEMPLATES.find((t) => t.id === "finance_floorplan")!.body).toMatch(/not a lender.*no access to credit data/);
    expect(CAMPAIGN_TEMPLATES.find((t) => t.id === "crm_dms")!.subject).toBe("You handle the inside. DealerIQ extends customer-facing sales.");
  });
  it("reads a saved audience filter safely", () => {
    expect(parseSegment({ categories: ["crm", 4], owner: 7 })).toEqual({ categories: ["crm"], regions: [], stages: [], size_tiers: [], owner: "mine" });
    expect(parseSegment(null).owner).toBe("mine");
  });
});

describe("email provider", () => {
  it("is simulation only and never live-ready", () => {
    expect(LIVE_CAMPAIGN_SENDING_ENABLED).toBe(false);
    expect(providerStatus()).toMatchObject({ mode: "simulation", liveReady: false });
    expect(providerStatus().blockers.length).toBeGreaterThan(0);
  });
});
