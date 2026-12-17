import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { dashboardPath } from "@/lib/dashboard-navigation";
import { isDealerStaff } from "@/lib/team/roles";
import { useSalesAccess } from "@/components/sales/SalesShell";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Building2, LogOut, Plus, Shield, UserRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { myMembershipsQuery, isPlatformAdminQuery } from "@/lib/queries";
import { ROLE_LABELS, type DealershipRole } from "@/lib/modules";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useDashboardPath } from "@/lib/use-dashboard-path";
import { allowedViewpoints, isManagementView, writeViewpoint } from "@/lib/workspace-viewpoint";
import { parseSetupPrefill, type SetupPrefill } from "@/lib/onboarding/setup-prefill";
import { WebsiteAutofill } from "@/components/onboarding/WebsiteAutofill";
import { stayOnSetup } from "@/lib/onboarding/setup-routing";

export const Route = createFileRoute("/_authenticated/app")({
  validateSearch: (search: Record<string, unknown>): { switch?: boolean } & Partial<Record<"setup" | "dealer" | "dealer_type" | "phone" | "website" | "city" | "state", string | undefined>> => {
    const p = parseSetupPrefill(search);
    return { switch: search['switch'] === true || search['switch'] === "true", setup: p.setup ? "1" : undefined, dealer: p.dealer, dealer_type: p.dealerType, phone: p.phone, website: p.website, city: p.city, state: p.state };
  },
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Your workspaces — DealerIQ Platform" },
      { name: "description", content: "Choose a dealership or consultant workspace, or set up a new dealership." },
      { property: "og:title", content: "Your workspaces — DealerIQ Platform" },
      { property: "og:description", content: "Choose a DealerIQ workspace." },
    ],
  }),
  component: WorkspacePicker,
});

const TIMEZONES = ["America/New_York", "America/Chicago", "America/Denver", "America/Phoenix", "America/Los_Angeles", "America/Anchorage", "Pacific/Honolulu"];

function WorkspacePicker() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const memberships = useQuery(myMembershipsQuery(user?.id ?? ""));
  const admin = useQuery(isPlatformAdminQuery(user?.id ?? ""));
  // Platform administrators may open any store; the database only returns this list to a verified
  // administrator, and opening a store they don't belong to still requires two-step verification.
  const allStores = useQuery({
    queryKey: ["platform-all-dealerships", user?.id ?? ""],
    enabled: !!user && admin.data === true,
    queryFn: async () => {
      const { data, error } = await supabase.from("dealerships").select("id, name").is("deleted_at", null).order("name").order("id");
      if (error) throw error;
      return data ?? [];
    },
  });
  const salesAccess = useSalesAccess();
  const dashboard = useDashboardPath();
  const search = Route.useSearch();
  const prefill: SetupPrefill = parseSetupPrefill(search);
  const stay = stayOnSetup(Boolean(search.switch), prefill.setup, memberships.data?.length ?? 0);
  const setupForm = useRef<HTMLFormElement>(null);
  const [creating, setCreating] = useState(prefill.setup);
  const [busy, setBusy] = useState(false);

  // Opening a workspace from this list is an explicit choice of viewpoint, limited to what these roles authorize.
  const chooseView = (id: string, roles: DealershipRole[], salesperson: boolean) => {
    if (!user) return;
    const allowed = allowedViewpoints(roles);
    const v = salesperson ? allowed.find((x) => x === "salesperson") : allowed.find(isManagementView);
    if (v) writeViewpoint(user.id, id, v);
  };
  const grouped = new Map<string, { name: string; roles: DealershipRole[]; adminOnly: boolean }>();
  for (const m of memberships.data ?? []) {
    const g = grouped.get(m.dealership_id) ?? { name: m.dealerships?.name ?? "Dealership", roles: [], adminOnly: true };
    g.roles.push(m.role);
    if (!m.platform_granted) g.adminOnly = false;
    grouped.set(m.dealership_id, g);
  }

  const otherStores = (allStores.data ?? []).filter((d) => !grouped.has(d.id));

  useEffect(() => {
    if (!stay && dashboard.ready && dashboard.path !== "/app") navigate({ to: dashboard.path, replace: true });
  }, [stay, dashboard.ready, dashboard.path, navigate]);

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const f = (k: string) => String(fd.get(k) ?? "");
    setBusy(true);
    const { data, error } = await supabase.rpc("create_dealership", {
      _name: f("name").trim(),
      _timezone: f("timezone"),
      _phone: f("phone"),
      _email: f("email"),
      _website: f("website"),
      _location_name: f("location"),
      _address: f("address"),
      _city: f("city"),
      _state: f("state"),
      _postal: f("postal"),
      _dealer_type: f("dealer_type"),
    });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Dealership created. You're the owner.");
    await qc.invalidateQueries({ queryKey: ["memberships"] });
    navigate({ to: "/d/$dealershipId/onboarding", params: { dealershipId: data as string } });
  }

  if (!stay && dashboard.error) return <p role="alert" className="p-8 text-destructive">Couldn't open your dashboard. Refresh to try again.</p>;
  if (!stay && (!dashboard.ready || dashboard.path !== "/app")) return <p role="status" className="p-8 text-muted-foreground">Opening your dashboard…</p>;
  return (
    <div className="min-h-screen">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <span className="font-display text-lg font-extrabold">
            Dealer<span className="text-primary">IQ</span> Platform
          </span>
          <div className="flex items-center gap-3 text-sm text-muted-foreground">
            {user?.email}
            <Button variant="ghost" size="sm" onClick={() => supabase.auth.signOut()}>
              <LogOut /> Sign out
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-6 py-10">
        <h1 className="text-3xl font-bold">Your workspaces</h1>
        <p className="mt-1 text-muted-foreground">Each dealership's records are kept separate.</p>

        {memberships.isLoading ? (
          <p className="mt-8 text-muted-foreground">Loading…</p>
        ) : memberships.isError ? (
          <p className="mt-8 text-destructive">Couldn't load your workspaces. Refresh to try again.</p>
        ) : grouped.size === 0 && !creating ? (
          <div className="mt-8 rounded-lg border border-dashed bg-card p-10 text-center">
            <Building2 className="mx-auto size-8 text-primary" />
            <h2 className="mt-3 text-xl font-bold">No dealership yet</h2>
            <p className="mt-1 text-muted-foreground">Set one up, or ask your manager for an invitation link.</p>
            <Button className="mt-5" onClick={() => setCreating(true)}>
              <Plus /> Set up a dealership
            </Button>
          </div>
        ) : (
          <div className="mt-8 grid gap-4 md:grid-cols-2">
            {[...grouped.entries()].map(([id, g]) => {
              const staff = isDealerStaff(g.roles);
              return (
                <div key={id} className="rounded-lg border bg-card p-5 shadow-card">
                  <h2 className="text-lg font-bold">{g.name}</h2>
                  <p className="text-sm text-muted-foreground">{g.adminOnly ? "Administrator access · two-step verification required" : g.roles.map((r) => ROLE_LABELS[r]).join(" · ")}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {staff && (
                      <Button asChild size="sm">
                        <Link to={dashboardPath(memberships.data ?? [], id)} onClick={() => chooseView(id, g.roles, false)}>
                          <Building2 /> Dashboard
                        </Link>
                      </Button>
                    )}
                    <Button asChild size="sm" variant={staff ? "outline" : "default"}>
                      <Link to="/c/$dealershipId/leads" params={{ dealershipId: id }} onClick={() => chooseView(id, g.roles, true)}>
                        <UserRound /> {staff ? "Salesperson view" : "Leads"}
                      </Link>
                    </Button>
                  </div>
                </div>
              );
            })}
            {!creating && (
              <button onClick={() => setCreating(true)} className="flex items-center justify-center gap-2 rounded-lg border border-dashed p-5 text-muted-foreground hover:border-primary hover:text-primary">
                <Plus className="size-4" /> Add another dealership
              </button>
            )}
          </div>
        )}

        {admin.data && (
          <section className="mt-10" aria-labelledby="all-stores-heading">
            <h2 id="all-stores-heading" className="text-xl font-bold">All dealership workspaces</h2>
            <p className="mt-1 text-sm text-muted-foreground">Available to you as a DealerIQ administrator. Two-step verification is required to open a store you are not a team member of.</p>
            {allStores.isLoading ? (
              <p className="mt-4 text-muted-foreground">Loading…</p>
            ) : allStores.isError ? (
              <p role="alert" className="mt-4 text-destructive">Couldn't load the dealership list. Refresh to try again.</p>
            ) : otherStores.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">Every dealership is already listed above.</p>
            ) : (
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {otherStores.map((d) => (
                  <div key={d.id} className="rounded-lg border bg-card p-5 shadow-card">
                    <h3 className="text-lg font-bold">{d.name}</h3>
                    <p className="text-sm text-muted-foreground">Administrator access</p>
                    <Button asChild size="sm" className="mt-4">
                      <Link to="/d/$dealershipId" params={{ dealershipId: d.id }}>
                        <Building2 /> Open workspace
                      </Link>
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {(salesAccess.data || admin.data) && (
          <Button asChild className="mt-6 mr-2">
            <Link to="/sales">DealerIQ Internal Sales CRM</Link>
          </Button>
        )}
        {admin.data && (
          <Button asChild variant="outline" className="mt-6">
            <Link to="/admin">
              <Shield /> DealerIQ administration
            </Link>
          </Button>
        )}

        {creating && (
          <form ref={setupForm} onSubmit={create} className="mt-8 space-y-6 rounded-lg border bg-card p-6 shadow-card">
            <h2 className="text-xl font-bold">Set up a dealership</h2>
            {prefill.setup && <p className="text-sm text-muted-foreground">We filled in what you entered at registration. Check it, then create your dealership. You will be its owner.</p>}
            <WebsiteAutofill form={setupForm} initialWebsite={prefill.website} />
            <div className="grid gap-4 md:grid-cols-2">
              <Field name="name" label="Dealership name" required defaultValue={prefill.dealer} />
              <div className="space-y-1.5">
                <Label htmlFor="dealer_type">Type</Label>
                <select id="dealer_type" name="dealer_type" defaultValue={prefill.dealerType ?? "independent"} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
                  <option value="independent">Independent</option>
                  <option value="franchise">Franchise store</option>
                  <option value="group_store">Dealership group store</option>
                </select>
              </div>
              <Field name="phone" label="Main phone" type="tel" defaultValue={prefill.phone} />
              <Field name="email" label="Contact email" type="email" />
              <Field name="website" label="Website" type="url" placeholder="https://" defaultValue={prefill.website} />
              <div className="space-y-1.5">
                <Label htmlFor="timezone">Timezone</Label>
                <select id="timezone" name="timezone" defaultValue="America/Chicago" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
                  {TIMEZONES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </div>
            </div>
            <h3 className="font-bold">First location</h3>
            <div className="grid gap-4 md:grid-cols-2">
              <Field name="location" label="Location name" placeholder="Main Store" />
              <Field name="address" label="Street address" />
              <Field name="city" label="City" defaultValue={prefill.city} />
              <div className="grid grid-cols-2 gap-4">
                <Field name="state" label="State" maxLength={2} defaultValue={prefill.state} />
                <Field name="postal" label="ZIP" />
              </div>
            </div>
            <div className="flex gap-2">
              <Button type="submit" disabled={busy}>{busy ? "Creating…" : "Create dealership"}</Button>
              <Button type="button" variant="ghost" onClick={() => setCreating(false)}>Cancel</Button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}

function Field({ name, label, ...rest }: { name: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} {...rest} />
    </div>
  );
}
