import { describe, it, expect } from "vitest";
import { nextActions } from "./states";
const base = { sandbox: false, vault_status: "not_offered" };
describe("paperwork actions", () => {
  it("real credit applications cannot be sent without a provider", () => { expect(nextActions({ ...base, kind: "credit_application", status: "not_sent" })).toEqual([]); });
  it("real approved contracts cannot be sent without e-sign provider", () => { expect(nextActions({ ...base, kind: "contract", status: "approved" })).toEqual([]); });
  it("draft contract approval is manager-only", () => { expect(nextActions({ ...base, kind: "contract", status: "draft" })[0]!).toMatchObject({ action: "approve", managerOnly: true }); });
  it("vault is offered only after signing", () => {
    expect(nextActions({ ...base, sandbox: true, kind: "contract", status: "viewed" }).some((a) => a.action === "vault_offer")).toBe(false);
    expect(nextActions({ ...base, sandbox: true, kind: "contract", status: "signed" })[0]?.action).toBe("vault_offer");
  });
});
