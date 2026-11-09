import { describe, it, expect } from "vitest";
import { partnerHeaders, signPayload, invitePayload } from "./contract";
describe("HarborShield partner contract", () => {
  it("signs ts.METHOD.path.body like HarborShield verifies", async () => {
    const h = await partnerHeaders({ slug: "dealeriq", secret: "test-secret", tenant: "AAAAAAAA-1111-1111-1111-111111111111", method: "post", pathWithQuery: "/api/public/renquest/v1/customers/invite", body: "{}", now: 1700000000000 });
    expect(h["x-renquest-signature"]).toBe(await signPayload("test-secret", "1700000000000.POST./api/public/renquest/v1/customers/invite.{}"));
    expect(h["x-renquest-tenant"]).toBe("aaaaaaaa-1111-1111-1111-111111111111");
  });
  it("sends only name, email and a dealer-namespaced id", () => {
    const p = invitePayload({ dealershipId: "d1", customerId: "c1", email: "a@b.co", firstName: "Ana", lastName: "Ruiz" });
    expect(p).toEqual({ external_customer_id: "d1:c1", email: "a@b.co", name: "Ana Ruiz" });
  });
  it("sends nothing without an email", () => expect(invitePayload({ dealershipId: "d", customerId: "c", email: null, firstName: "A", lastName: null })).toBeNull());
});
