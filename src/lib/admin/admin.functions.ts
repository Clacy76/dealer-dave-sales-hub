import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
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
      context.supabase.rpc("platform_dealership_directory"),
      context.supabase.from("audit_events").select("id,dealership_id,action,entity,created_at").order("created_at",{ascending:false}).limit(30),
    ]);
    if(dealers.error || audit.error) throw new Error("Corporate read unavailable");
    return {dealers:(dealers.data??[]).map(d=>({...d,vehicles:Number(d.vehicles),customers:Number(d.customers),users:Number(d.users),feeds:Number(d.feeds)})),audit:audit.data??[],mfa:context.claims["aal"]==="aal2",mode:"read-only staging"};
  });

const friendly=(m:string)=>/Two-step|aal/i.test(m)?"Two-step verification is required for this session before deleting or restoring a dealership."
  :/Platform administrator role/i.test(m)?"Platform administrator role required."
  :/short ID|RESTORE|already deleted|not deleted|not found/i.test(m)?m:"The change could not be saved. Nothing was changed.";

/** Soft delete: database RPC re-verifies platform admin + aal2, audits, and preserves all related data. */
export const deleteDealership = createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .inputValidator(d=>z.object({id:z.string().uuid(),confirm:z.string().max(20),reason:z.string().max(300).optional()}).parse(d))
  .handler(async ({data,context})=>{
    const {error}=await context.supabase.rpc("platform_dealership_delete",{_dealership_id:data.id,_confirm:data.confirm.trim().toLowerCase(),...(data.reason?{_reason:data.reason}:{})});
    if(error){console.error("dealership delete failed",error.message);return {ok:false as const,error:friendly(error.message)};}
    return {ok:true as const};
  });

export const restoreDealership = createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .inputValidator(d=>z.object({id:z.string().uuid(),confirm:z.string().max(20)}).parse(d))
  .handler(async ({data,context})=>{
    const {error}=await context.supabase.rpc("platform_dealership_restore",{_dealership_id:data.id,_confirm:data.confirm.trim()});
    if(error){console.error("dealership restore failed",error.message);return {ok:false as const,error:friendly(error.message)};}
    return {ok:true as const};
  });

export const corporateChange = createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .handler(async ({context})=>{
    const {data,error}=await context.supabase.from("user_roles").select("role").eq("user_id",context.userId).eq("role","platform_admin").maybeSingle();
    if(error) throw new Error("Unable to verify authority");
    assertCorporateAccess({verifiedPlatformRole:data?.role==="platform_admin",aal:typeof context.claims["aal"]==="string"?context.claims["aal"]:null},import.meta.env.PROD);
    return assertAdminMutationAllowed();
  });
