import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { claimMessage } from "@/lib/admin/admin-access";
import { pageMeta } from "@/lib/route-meta";
export const Route=createFileRoute("/_authenticated/admin-invite/$token")({head:()=>pageMeta("Administrator invitation — DealerIQ","Accept a platform administrator invitation."),component:Claim});
function Claim(){
  const {token}=Route.useParams();const {user}=useAuth();const [msg,setMsg]=useState<string|null>(null);const [ok,setOk]=useState(false);const [busy,setBusy]=useState(false);
  return <main className="mx-auto max-w-md p-8"><h1 className="mb-2 text-2xl font-semibold">Administrator invitation</h1>
    <p className="mb-4 text-sm text-muted-foreground">Signed in as {user?.email}. The invitation only works if this is the invited, verified email.</p>
    {msg&&<p role="status" className="mb-4 rounded border p-3 text-sm">{msg}</p>}
    {ok?<Button asChild><Link to="/super-admin/admins">Open Administrator Access</Link></Button>:
    <Button disabled={busy} onClick={async()=>{setBusy(true);const r=await supabase.rpc("platform_admin_claim",{_token:token});setBusy(false);if(r.error)setMsg(r.error.message);else{const s=(r.data as {status:string}).status;setMsg(claimMessage(s));setOk(s==="granted");}}}>Accept invitation</Button>}
  </main>;
}
