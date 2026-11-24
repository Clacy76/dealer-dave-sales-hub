import { describe, it, expect } from "vitest";
import { trialSession, seededJourneys, TRIAL_TTL_MS } from "./inventory";
describe("public trial", () => {
  it("keeps an unexpired trial", () => { const s={id:"a",expires:2000}; expect(trialSession(s,1000,()=>"b").session.id).toBe("a"); });
  it("replaces an expired trial after 24 hours", () => { const r=trialSession({id:"a",expires:1000},1000,()=>"b"); expect(r.session).toEqual({id:"b",expires:1000+TRIAL_TTL_MS}); expect(r.expired).toBe(true); });
  it("seeds one waiting handoff", () => { expect(seededJourneys().filter(j=>j.handoff==="requested")).toHaveLength(1); });
});
