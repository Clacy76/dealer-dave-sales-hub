import { useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { WorkspaceShell, Denied } from "@/components/WorkspaceShell";
import { RequireTwoStep } from "@/components/security/RequireTwoStep";

export const SALES_NAV = [
  { to: "/sales", label: "My Leads" },
  { to: "/sales/campaigns", label: "Campaigns" },
  { to: "/sales/calendar", label: "Calendar" },
  { to: "/sales/cards", label: "Cards & Lanyards" },
];
export type SalesStaff = { user_id: string; email: string; role: string; active: boolean };
export type SalesCtx = { userId: string; role: "rep" | "manager"; staff: SalesStaff[] };

/** Gate: requires an active DealerIQ Sales row (verified in the database). Dealership staff/shoppers see Denied. */
export function useSalesAccess() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["diq-sales-access", user?.id], enabled: !!user, staleTime: 60_000,
    queryFn: async (): Promise<SalesCtx | null> => {
      if (!user) return null;
      const claim = await supabase.rpc("diq_sales_claim_preapproval"); // exact confirmed-email admin approvals only
      if (claim.error) throw claim.error;
      const r = await supabase.rpc("diq_sales_role", { _uid: user.id });
      if (r.error) throw r.error;
      if (r.data !== "rep" && r.data !== "manager") return null;
      const d = await supabase.rpc("diq_sales_directory");
      if (d.error) throw d.error;
      return { userId: user.id, role: r.data, staff: (d.data ?? []) as SalesStaff[] };
    },
  });
}

/** Platform admins pass the same two-step check as Corporate Admin, then the database treats them as managers. */
export function SalesShell(props: { children: (ctx: SalesCtx) => ReactNode }) {
  return <RequireTwoStep><SalesGate {...props} /></RequireTwoStep>;
}
function SalesGate({ children }: { children: (ctx: SalesCtx) => ReactNode }) {
  const access = useSalesAccess();
  const admin = useQuery({ queryKey: ["is-platform-admin", access.data?.userId], enabled: !!access.data, queryFn: async () => { if (!access.data) return false; const r = await supabase.rpc("has_role", { _user_id: access.data.userId, _role: "platform_admin" }); if (r.error) throw r.error; return !!r.data; } });
  if (access.isPending) return <p className="p-10" role="status">Checking DealerIQ Sales access…</p>;
  if (access.isError) return <main className="mx-auto max-w-lg p-10"><Denied message="DealerIQ Sales access couldn't be checked. No access was changed." /><Button onClick={() => void access.refetch()}>Retry Sales access</Button><SalesSignOut /></main>;
  if (!access.data) return <RequestAccess />;
  const role = access.data.role;
  const nav = SALES_NAV.map((item) => item.to === "/sales" && role === "manager" ? { ...item, label: "Team Leads" } : item).concat(admin.data ? [{ to: "/super-admin/sales-team", label: "Team Access" }] : []);
  return <WorkspaceShell title="DealerIQ Sales" subtitle={access.data.role === "manager" ? "Sales manager" : "Sales rep"} nav={nav}>{children(access.data)}</WorkspaceShell>;
}

export const staffName = (staff: SalesStaff[], id: string | null) => (id ? staff.find((s) => s.user_id === id)?.email ?? "Assigned rep (not in this directory)" : "Unassigned");

/** Signed-in non-staff can ask to join; this only records a pending request that a platform admin must approve. */
function RequestAccess() {
  const { user } = useAuth(); const qc = useQueryClient(); const [busy, setBusy] = useState(false);
  const req = useQuery({ queryKey: ["diq-sales-my-request", user?.id], enabled: !!user, queryFn: async () => { if (!user) return null; const r = await supabase.from("diq_sales_access_requests").select("status, updated_at").eq("user_id", user.id).order("updated_at", { ascending: false }).limit(1).maybeSingle(); if (r.error) throw r.error; return r.data; } });
  const ask = async () => {
    setBusy(true); const r = await supabase.rpc("diq_sales_request_access", {}); setBusy(false);
    if (r.error) { toast.error(r.error.message); return; }
    if ((r.data as { status: string }).status === "already_active") { qc.invalidateQueries({ queryKey: ["diq-sales-access"] }); return; }
    toast.success("Request sent to DealerIQ administrators."); qc.invalidateQueries({ queryKey: ["diq-sales-my-request"] });
  };
  const st = req.data?.status;
  return <main className="mx-auto max-w-lg p-10 text-center">
    <h1 className="mb-2 font-display text-2xl font-bold">DealerIQ Sales team</h1>
    <p className="mb-4 text-muted-foreground">This area is for DealerIQ's internal sales team. Your account doesn't have access yet.</p>
    <p className="mb-4 text-sm text-muted-foreground">Signed in as {user?.email}. Use the exact email your administrator approved. Dealership roles do not grant Sales CRM access.</p>
    {req.isPending ? <p role="status">Checking your request…</p>
      : st === "pending" || st === "preapproved" ? <p role="status" className="rounded-md border bg-card p-3 font-semibold">{st === "preapproved" ? "Your administrator pre-approved this email. Confirm your email, then sign in again; contact them if access remains pending." : "Access requested — pending approval by a DealerIQ administrator."}</p>
      : <>{st === "rejected" && <p className="mb-2 text-sm text-destructive">Your earlier request wasn't approved. You can ask again.</p>}<Button onClick={ask} disabled={busy}>{busy ? "Sending…" : "Request access"}</Button></>}
    <SalesSignOut />
  </main>;
}

function SalesSignOut() {
  const qc = useQueryClient(); const navigate = useNavigate();
  return <Button variant="link" className="mt-4" onClick={async () => { await qc.cancelQueries(); qc.clear(); await supabase.auth.signOut(); await navigate({ to: "/auth", search: { next: "/sales" }, replace: true }); }}>Sign out and use another email</Button>;
}
