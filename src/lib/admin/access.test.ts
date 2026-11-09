import { describe, it, expect } from "vitest";
import { assertCorporateAccess, assertAdminMutationAllowed, delegatedAccess } from "./access";
describe("staging corporate authority",()=>{
  it("dealer owner and manager never substitute for verified platform role",()=>{
    for(const role of ["owner","sales_manager","consultant","inventory_staff"]){expect(()=>assertCorporateAccess({verifiedPlatformRole:role==="platform_admin",aal:"aal2"},false)).toThrow();}
  });
  it("production requires MFA even for verified platform role",()=>{expect(()=>assertCorporateAccess({verifiedPlatformRole:true,aal:"aal1"},true)).toThrow();expect(()=>assertCorporateAccess({verifiedPlatformRole:true,aal:"aal2"},true)).not.toThrow();});
  it("all new privileged mutations remain default denied in staging",()=>{expect(()=>assertAdminMutationAllowed()).toThrow();});
  it("manager cannot change billing or grant owner; no cross-tenant delegation",()=>{expect(delegatedAccess(["sales_manager"],"billing",true)).toBe(false);expect(delegatedAccess(["sales_manager"],"owner_grant",true)).toBe(false);expect(delegatedAccess(["sales_manager"],"staff_operations",true)).toBe(true);expect(delegatedAccess(["owner"],"staff_operations",false)).toBe(false);});
});