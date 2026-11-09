import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { WorkspaceShell, PageHeader, Denied } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth";
import { ADMIN_NAV, grantMessage } from "@/lib/admin/admin-access";

export function AdminAccess(){
  const {user}=useAuth();const qc=useQueryClient();
  const [email,setEmail]=useState("");const [inviteEmail,setInviteEmail]=useState("");const [link,setLink]=useState<string|null>(null);const [busy,setBusy]=useState(false);
  const admins=useQuery({queryKey:["platform-admins",user?.id],enabled:!!user,queryFn:async()=>{const r=await supabase.rpc("platform_admin_list");if(r.error)throw r.error;return r.data??[];}});
  const invites=useQuery({queryKey:["platform-invites",user?.id],enabled:admins.isSuccess,queryFn:async()=>{const r=await supabase.from("platform_admin_invites").select("id,email,created_at,expires_at,accepted_at,revoked_at").order("created_at",{ascending:false}).limit(20);if(r.error)throw r.error;return r.data??[];}});
  const audit=useQuery({queryKey:["platform-admin-audit",user?.id],enabled:admins.isSuccess,queryFn:async()=>{const r=await supabase.from("platform_admin_audit").select("id,action,target_email,actor_id,created_at").order("created_at",{ascending:false}).limit(25);if(r.error)throw r.error;return r.data??[];}});
  if(admins.isPending)return <p className="p-10" role="status">Verifying administrator access…</p>;
  if(admins.isError)return <Denied message="Platform administrator access is required. Dealership owners and managers cannot open this page."/>;
  const refresh=()=>{qc.invalidateQueries({queryKey:["platform-admins"]});qc.invalidateQueries({queryKey:["platform-invites"]});qc.invalidateQueries({queryKey:["platform-admin-audit"]});};
  const run=async(fn:()=>PromiseLike<{data:unknown;error:{message:string}|null}>,ok?:(d:unknown)=>void)=>{setBusy(true);try{const r=await fn();if(r.error)toast.error(r.error.message);else{ok?.(r.data);refresh();}}finally{setBusy(false);}};
  const me=admins.data.find(a=>a.user_id===user?.id);const iAmOwner=!!me?.is_owner;
  const confirmRevoke=(what:string)=>window.prompt(`${what}\n\nType REVOKE to confirm.`)==="REVOKE"?"REVOKE":null;
  return <WorkspaceShell title="DealerIQ Corporate" subtitle="Super administrator" nav={ADMIN_NAV}>
    <PageHeader title="Administrator Access" eyebrow="Platform-wide" description="Platform administrators manage every dealership and global setting. Dealership owners and managers are separate and are not listed here."/>
    <section className="mb-8 rounded-lg border bg-card p-4">
      <h2 className="mb-3 font-semibold">Current administrators</h2>
      <ul className="divide-y">{admins.data.map(a=><li key={a.user_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
        <div><span className="font-medium">{a.email}</span> {a.is_owner&&<span className="ml-2 rounded bg-primary px-2 py-0.5 text-xs text-primary-foreground">Owner</span>} {a.user_id===user?.id&&<span className="ml-1 text-xs text-muted-foreground">(you)</span>}<div className="text-xs text-muted-foreground">{a.email_verified?"Verified email":"Unverified"} · last sign-in {a.last_sign_in_at?new Date(a.last_sign_in_at).toLocaleString():"never"}</div></div>
        <div className="flex gap-2">
          {iAmOwner&&!a.is_owner&&<Button size="sm" variant="outline" disabled={busy} onClick={()=>run(()=>supabase.rpc("platform_owner_set",{_user_id:a.user_id,_owner:true,_confirm:""}),()=>toast.success("Owner designation added"))}>Make owner</Button>}
          {iAmOwner&&a.is_owner&&a.user_id!==user?.id&&<Button size="sm" variant="outline" disabled={busy} onClick={()=>{const c=confirmRevoke(`Remove owner designation from ${a.email}?`);if(c)run(()=>supabase.rpc("platform_owner_set",{_user_id:a.user_id,_owner:false,_confirm:c}),()=>toast.success("Owner designation removed"));}}>Remove owner</Button>}
          {!a.is_owner&&a.user_id!==user?.id&&<Button size="sm" variant="destructive" disabled={busy} onClick={()=>{const c=confirmRevoke(`Revoke all platform administrator access from ${a.email}?`);if(c)run(()=>supabase.rpc("platform_admin_revoke",{_user_id:a.user_id,_confirm:c}),()=>toast.success("Access revoked"));}}>Revoke</Button>}
        </div></li>)}</ul>
      <p className="mt-2 text-xs text-muted-foreground">You can't revoke yourself, an owner, or the last administrator.</p>
    </section>
    <div className="mb-8 grid gap-4 md:grid-cols-2">
      <form className="rounded-lg border bg-card p-4" onSubmit={e=>{e.preventDefault();run(()=>supabase.rpc("platform_admin_grant",{_email:email}),d=>{toast.message(grantMessage((d as {status:string}).status));setEmail("");});}}>
        <h2 className="mb-1 font-semibold">Grant an existing user</h2><p className="mb-3 text-xs text-muted-foreground">Only works for an account whose email is already verified.</p>
        <div className="flex gap-2"><Input type="email" required placeholder="name@company.com" value={email} onChange={e=>setEmail(e.target.value)} aria-label="Existing user email"/><Button disabled={busy}>Grant</Button></div>
      </form>
      <form className="rounded-lg border bg-card p-4" onSubmit={e=>{e.preventDefault();run(()=>supabase.rpc("platform_admin_invite",{_email:inviteEmail,_hours:72}),d=>{setLink(`${window.location.origin}/admin-invite/${(d as {token:string}).token}`);setInviteEmail("");});}}>
        <h2 className="mb-1 font-semibold">Invite a new administrator</h2><p className="mb-3 text-xs text-muted-foreground">Creates a link that expires in 72 hours and only works for that exact email after they sign in with it verified. No email is sent — copy and share it yourself.</p>
        <div className="flex gap-2"><Input type="email" required placeholder="name@company.com" value={inviteEmail} onChange={e=>setInviteEmail(e.target.value)} aria-label="Invite email"/><Button disabled={busy}>Create link</Button></div>
        {link&&<div className="mt-3 flex gap-2"><Input readOnly value={link} aria-label="Invite link"/><Button type="button" variant="outline" onClick={()=>{navigator.clipboard.writeText(link);toast.success("Link copied");}}>Copy</Button></div>}
        {link&&<p className="mt-1 text-xs text-muted-foreground">This link is shown once. Create a new one if it's lost.</p>}
      </form>
    </div>
    <section className="mb-8 rounded-lg border bg-card p-4"><h2 className="mb-3 font-semibold">Invitations</h2>
      {(invites.data??[]).length===0?<p className="text-sm text-muted-foreground">No invitations yet.</p>:<ul className="divide-y text-sm">{invites.data!.map(i=>{const open=!i.accepted_at&&!i.revoked_at&&new Date(i.expires_at)>new Date();return <li key={i.id} className="flex items-center justify-between py-2"><span>{i.email} · {i.accepted_at?"Accepted":i.revoked_at?"Cancelled":open?`Open until ${new Date(i.expires_at).toLocaleString()}`:"Expired"}</span>{open&&<Button size="sm" variant="outline" disabled={busy} onClick={()=>{if(window.confirm(`Cancel invitation for ${i.email}?`))run(()=>supabase.rpc("platform_admin_invite_revoke",{_id:i.id}));}}>Cancel</Button>}</li>;})}</ul>}
    </section>
    <section className="rounded-lg border bg-card p-4"><h2 className="mb-3 font-semibold">Access history</h2>
      <ul className="divide-y text-sm">{(audit.data??[]).map(e=><li key={e.id} className="py-1.5">{new Date(e.created_at).toLocaleString()} · <b>{e.action}</b> · {e.target_email??"—"} · by {admins.data.find(a=>a.user_id===e.actor_id)?.email??e.actor_id.slice(0,8)}</li>)}</ul>
    </section>
  </WorkspaceShell>;
}
