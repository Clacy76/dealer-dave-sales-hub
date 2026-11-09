import { describe,it,expect } from "vitest";
import {emptyContactChoices,hasCurrentAcknowledgment,POLICY_VERSION} from "./policies";
describe("affirmative policy and channel choices",()=>{
  it("never prechecks SMS, calls or email and keeps choices independent",()=>{const c=emptyContactChoices();expect(c).toEqual({sms:false,calls:false,email:false});c.sms=true;expect(c.calls).toBe(false);expect(c.email).toBe(false);});
  it("requires affirmative current-version acknowledgment",()=>{expect(hasCurrentAcknowledgment(null,POLICY_VERSION)).toBe(false);expect(hasCurrentAcknowledgment({version:"old",affirmative:true},POLICY_VERSION)).toBe(false);expect(hasCurrentAcknowledgment({version:POLICY_VERSION,affirmative:false},POLICY_VERSION)).toBe(false);expect(hasCurrentAcknowledgment({version:POLICY_VERSION,affirmative:true},POLICY_VERSION)).toBe(true);});
});