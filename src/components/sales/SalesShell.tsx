import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { WorkspaceShell, Denied } from "@/components/WorkspaceShell";
import { RequireTwoStep } from "@/components/security/RequireTwoStep";

export const SALES_NAV = [
  { to: "/sales", label: "My Leads" },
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
      const r = await supabase.rpc("diq_sales_role", { _uid: user!.id });
      if (r.error) throw r.error;
      if (r.data !== "rep" && r.data !== "manager") return null;
      const d = await supabase.rpc("diq_sales_directory");
      if (d.error) throw d.error;
      return { userId: user!.id, role: r.data, staff: (d.data ?? []) as SalesStaff[] };
    },
  });
}

/** Platform admins pass the same two-step check as Corporate Admin, then the database treats them as managers. */
export function SalesShell(props: { children: (ctx: SalesCtx) => ReactNode }) {
  return <RequireTwoStep><SalesGate {...props} /></RequireTwoStep>;
}
function SalesGate({ children }: { children: (ctx: SalesCtx) => ReactNode }) {
  const access = useSalesAccess();
  const admin = useQuery({ queryKey: ["is-platform-admin", access.data?.userId], enabled: !!access.data, queryFn: async () => { const r = await supabase.rpc("has_role", { _user_id: access.data!.userId, _role: "platform_admin" }); if (r.error) throw r.error; return !!r.data; } });
  if (access.isPending) return <p className="p-10" role="status">Checking DealerIQ Sales access…</p>;
  if (access.isError || !access.data) return <Denied message="DealerIQ Sales is for DealerIQ's internal sales team. Ask a platform administrator for access." />;
  const nav = SALES_NAV.map((item) => item.to === "/sales" && access.data!.role === "manager" ? { ...item, label: "Team Leads" } : item).concat(admin.data ? [{ to: "/super-admin/sales-team", label: "Team Access" }] : []);
  return <WorkspaceShell title="DealerIQ Sales" subtitle={access.data.role === "manager" ? "Sales manager" : "Sales rep"} nav={nav}>{children(access.data)}</WorkspaceShell>;
}

export const staffName = (staff: SalesStaff[], id: string | null) => (id ? staff.find((s) => s.user_id === id)?.email ?? "Former rep" : "Unassigned");
