import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { ShieldCheck, Search, LockKeyhole } from "lucide-react";
import { corporateOverview } from "@/lib/admin/admin.functions";
import { CORPORATE_CONTROLS } from "@/lib/admin/catalog";
import { WorkspaceShell, PageHeader, Denied } from "@/components/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useAuth } from "@/lib/auth";
import { ADMIN_NAV } from "@/lib/admin/admin-access";
import { FeedHealth } from "@/components/feeds/FeedHealth";

export function CorporateConsole(){
  const {user}=useAuth();const load=useServerFn(corporateOverview);const [search,setSearch]=useState("");
  const query=useQuery({queryKey:["corporate-overview",user?.id],queryFn:()=>load(),enabled:!!user});
  if(query.isPending)return <p className="p-10" role="status">Verifying corporate access…</p>;
  if(query.isError)return <Denied message="Verified platform administrator access is required; production also requires multi-factor authentication."/>;
  const data=query.data;
  return <WorkspaceShell title="DealerIQ Corporate" subtitle="Super administrator · staging" nav={ADMIN_NAV}>
    <PageHeader title="Corporate control center" eyebrow="DealerIQ 2.0 · STAGING" description="Verified platform authority · Read-only" action={<div className="flex gap-2"><Button asChild><Link to="/super-admin/admins"><LockKeyhole/>Administrator Access</Link></Button><Button asChild variant="outline"><Link to="/policies"><ShieldCheck/>Policy review</Link></Button></div>}/>
    <div role="status" className="mb-6 border-l-4 border-warning bg-warning/10 p-4 text-sm text-foreground"><strong>Shared database · privileged changes blocked.</strong> {data.mfa?"MFA verified for this session.":"MFA not verified for this session; production access will require MFA."} No account suspension, billing change, provider activation or impersonation is enabled.</div>
    <Tabs defaultValue="dealers"><TabsList className="flex h-auto flex-wrap justify-start"><TabsTrigger value="dealers">Dealerships</TabsTrigger><TabsTrigger value="feeds">Feed health</TabsTrigger><TabsTrigger value="ai">AI oversight</TabsTrigger><TabsTrigger value="controls">Controls & limits</TabsTrigger><TabsTrigger value="audit">Audit metadata</TabsTrigger></TabsList>
      <TabsContent value="feeds"><FeedHealth /></TabsContent>
      <TabsContent value="ai"><h2 className="mt-5 text-lg font-semibold">AI Team oversight · Read-only staging</h2><p className="my-3 text-sm text-muted-foreground">Measured usage, spend ceilings, agent entitlements and independent Dave pause are blocked pending isolated quota and audit controls. Directory access does not grant dealership support access.</p><ul className="divide-y divide-border">{data.dealers.map(d=><li key={d.id} className="flex flex-wrap justify-between gap-3 py-4"><span className="font-semibold">{d.name}</span><span className="text-sm text-muted-foreground">AI usage / spend: unavailable · Controls blocked</span></li>)}</ul></TabsContent>
      <TabsContent value="dealers"><div className="my-5 flex flex-wrap items-center gap-4 border-y border-border py-4"><span className="font-semibold">{data.dealers.length} dealerships</span><span className="text-sm text-muted-foreground">Usage, subscriptions and lifecycle states not configured</span></div><div className="mb-4 flex items-center gap-2"><Search className="size-4 text-muted-foreground"/><Input aria-label="Find dealership" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find dealership" className="max-w-sm"/><Button disabled title="Lifecycle write controls await isolated migration"><LockKeyhole/>Create dealer</Button></div>
      <div className="overflow-x-auto border-y border-border"><table className="w-full text-left text-sm"><thead className="bg-muted text-muted-foreground"><tr><th className="p-3">Dealership</th><th className="p-3">Type</th><th className="p-3">Timezone</th><th className="p-3">Onboarding</th><th className="p-3">Account state</th></tr></thead><tbody>{data.dealers.filter(d=>d.name.toLowerCase().includes(search.toLowerCase())).map(d=><tr key={d.id} className="border-t border-border"><td className="p-3 font-semibold">{d.name}</td><td className="p-3">{d.dealer_type}</td><td className="p-3">{d.timezone}</td><td className="p-3">{d.onboarding_completed?"Completed":"Incomplete"}</td><td className="p-3 text-muted-foreground">Not implemented</td></tr>)}</tbody></table></div></TabsContent>
      <TabsContent value="controls"><div className="mt-5 divide-y divide-border">{CORPORATE_CONTROLS.map(c=><details key={c.title} className="py-4"><summary className="cursor-pointer font-semibold">{c.title}<span className="ms-3 text-xs font-normal text-muted-foreground">{c.status}</span></summary><p className="mt-3 text-sm">{c.items}</p><p className="mt-2 text-sm text-muted-foreground">{c.blocker}</p></details>)}</div></TabsContent>
      <TabsContent value="audit"><p className="my-4 text-sm text-muted-foreground">Latest 30 existing audit entries; metadata only. Not a complete privileged-action or support-session audit.</p><ul className="divide-y divide-border">{data.audit.map(a=><li key={a.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><span className="font-medium">{a.action} · {a.entity}</span><time className="text-muted-foreground">{new Date(a.created_at).toLocaleString()}</time></li>)}</ul></TabsContent>
    </Tabs>
  </WorkspaceShell>;
}