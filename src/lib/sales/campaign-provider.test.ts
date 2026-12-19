import { expect, it, vi } from "vitest";
import { organizationCampaignProvider } from "./campaign-provider.server";
it("the organization email interface refuses delivery and never calls the network", async () => {
  const fetch = vi.spyOn(globalThis, "fetch");
  const result = await organizationCampaignProvider().send({ campaignId: "synthetic", approvedContentVersion: 1, approvedAudienceVersion: 1, idempotencyKey: "synthetic:1:fictional@example.com",
    from: { name: "Fictional", email: "sender@example.com" }, replyTo: "reply@example.com", to: "fictional@example.com", subject: "Synthetic", text: "Test" });
  expect(result).toMatchObject({ ok: false, sent: 0 });
  expect(result.blockers).toContain("Live sending is switched off for this app.");
  expect(fetch).not.toHaveBeenCalled();
  fetch.mockRestore();
});
