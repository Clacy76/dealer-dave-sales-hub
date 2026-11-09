import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertCorporateAccess, assertAdminMutationAllowed } from "./access";

export const corporateOverview = createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .handler(async ({context})=>{
    const {data:role,error:roleError}=await context.supabase.from("user_roles").select("role").eq("user_id",context.userId).eq("role","platform_admin").maybeSingle();
    if(roleError) throw new Error("Unable to verify platform authority");
    // This new corporate surface requires MFA on production builds. Staging read-only access is permitted.
    assertCorporateAccess({verifiedPlatformRole:role?.role==="platform_admin",aal:typeof context.claims["aal"]==="string"?context.claims["aal"]:null},import.meta.env.PROD);
    const [dealers,audit]=await Promise.all([
      context.supabase.from("dealerships").select("id,name,dealer_type,timezone,created_at,onboarding_completed").order("created_at",{ascending:false}),
      context.supabase.from("audit_events").select("id,dealership_id,action,entity,created_at").order("created_at",{ascending:false}).limit(30),
    ]);
    if(dealers.error || audit.error) throw new Error("Corporate read unavailable");
    return {dealers:dealers.data??[],audit:audit.data??[],mfa:context.claims["aal"]==="aal2",mode:"read-only staging"};
  });

export const corporateChange = createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .handler(async ({context})=>{
    const {data,error}=await context.supabase.from("user_roles").select("role").eq("user_id",context.userId).eq("role","platform_admin").maybeSingle();
    if(error) throw new Error("Unable to verify authority");
    assertCorporateAccess({verifiedPlatformRole:data?.role==="platform_admin",aal:typeof context.claims["aal"]==="string"?context.claims["aal"]:null},import.meta.env.PROD);
    return assertAdminMutationAllowed();
  });