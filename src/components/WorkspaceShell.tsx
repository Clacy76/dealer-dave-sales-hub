import { Link, useLocation } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { PreferencesMenu } from "@/components/PreferencesMenu";
import { usePrefs } from "@/lib/i18n";
import { dealershipQuery } from "@/lib/queries";
import { ArrowLeftRight, LogOut, Menu, X, Gauge, Users, MessagesSquare, Calculator, Car, IdCard, GraduationCap, Printer, Settings, Plug, Landmark, LayoutDashboard, UsersRound, CircleDot, Megaphone, ShieldCheck, BellRing } from "lucide-react";
import { AlertBell } from "@/components/alerts/AlertBell";
import showroom from "@/assets/showroom-hero-blue.jpg";
import { useAuth } from "@/lib/auth";
import { workspaceKey } from "@/lib/dashboard-navigation";

const ICONS: Record<string, typeof Gauge> = { "My Day": Gauge, Overview: LayoutDashboard, Dashboard: LayoutDashboard, Leads: Users, Conversations: MessagesSquare, "Deal Desk": Calculator, Deals: Calculator, Inventory: Car, "Inventory & Print": Printer, Print: Printer, "My Card & Profile": IdCard, Academy: GraduationCap, Settings, Team: UsersRound, Integrations: Plug, Lenders: Landmark, Marketing: Megaphone, "HarborShield 360": ShieldCheck, Finance: Landmark, "Alert Routing": BellRing };
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export type NavItem = { to: string; label: string; badge?: string | undefined };

export function WorkspaceShell({ title, subtitle, nav, children }: { title: string; subtitle: string; nav: NavItem[]; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const { user } = useAuth();
  const home = nav.find((n) => n.label === "Dashboard")?.to ?? nav[0]?.to ?? "/dashboard";
  const dealershipId = /^\/(?:c|d)\/([0-9a-f-]{36})/.exec(pathname)?.[1];
  const { t, nav: navT, setDealerPalette } = usePrefs();
  const dealer = useQuery({ ...dealershipQuery(dealershipId ?? ""), enabled: !!dealershipId });
  const brand = dealer.data?.brand_palette ?? null;
  useEffect(() => { if (dealer.isSuccess) setDealerPalette(brand); }, [dealer.isSuccess, brand, setDealerPalette]);
  useEffect(() => { if (user && dealershipId) { try { localStorage.setItem(workspaceKey(user.id), dealershipId); } catch { /* storage unavailable */ } } }, [user, dealershipId]);

  const sidebar = (
    <nav aria-label="Workspace" className="flex h-full flex-col border-e-2 border-sidebar-primary/50 bg-sidebar text-sidebar-foreground">
      <div className="border-b border-sidebar-border px-5 py-5">
        <Link to={home} aria-label="DealerIQ dashboard" onClick={() => setOpen(false)} dir="ltr" translate="no" className="flex min-h-11 items-center gap-2 font-display text-lg font-extrabold text-sidebar-accent-foreground">
          <span className="grid size-8 place-items-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground"><Car className="size-4" /></span>
          Dealer<span className="-ml-2 text-sidebar-primary">IQ</span>
        </Link>
        <div className="relative -mx-5 mt-4 h-32 overflow-hidden border-y border-sidebar-primary/40">
          <img src={showroom} alt="" aria-hidden="true" width={1920} height={640} className="size-full object-cover object-[80%_center]" />
          <div className="absolute inset-x-0 bottom-0 h-1 bg-sidebar-primary" aria-hidden="true" />
        </div>
        <div className="mt-4 rounded-lg bg-sidebar-accent/60 px-3 py-2">
          <p className="truncate text-sm font-semibold text-sidebar-accent-foreground">{title}</p>
          <p className="text-[11px] uppercase tracking-wider text-sidebar-primary">{subtitle}</p>
        </div>
      </div>
      <ul className="flex-1 space-y-0.5 overflow-y-auto p-3">
        {nav.map((n) => {
          const active = pathname === n.to || (n.to.split("/").length > 3 && pathname.startsWith(n.to + "/"));
          return (
            <li key={n.to}>
              {n.label === "Leads" && <p className="px-3 pb-2 pt-4 text-[10px] font-semibold uppercase text-sidebar-foreground">Customers</p>}
              {n.label === "Inventory" && <p className="px-3 pb-2 pt-4 text-[10px] font-semibold uppercase text-sidebar-foreground">Inventory & operations</p>}
              {n.label === "Dave Agent Studio" && <p className="px-3 pb-2 pt-4 text-[10px] font-semibold uppercase text-sidebar-foreground">Outreach & administration</p>}
              <Link
                to={n.to}
                aria-current={active ? "page" : undefined}
                onClick={() => setOpen(false)}
                className={cn(
                  "relative flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                  active && "bg-sidebar-primary font-semibold text-sidebar-primary-foreground",
                )}
              >
                <span className="flex items-center gap-3">{(() => { const I = ICONS[n.label] ?? CircleDot; return <I className={cn("size-4", !active && "opacity-70")} />; })()}{navT(n.label)}</span>
                {n.badge && <span className="text-[10px] uppercase tracking-wide opacity-60">{n.badge}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="space-y-1 border-t border-sidebar-border p-3 text-sm">
        <Link to="/app" search={{ switch: true }} className="flex min-h-11 items-center gap-2 rounded-md px-3 py-2 hover:bg-sidebar-accent">
          <ArrowLeftRight className="size-4" /> {t("nav.switchWorkspace")}
        </Link>
        <Button variant="ghost" onClick={() => supabase.auth.signOut()} className="flex w-full justify-start gap-2 rounded-md px-3 py-2 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground">
          <LogOut className="size-4" /> {t("nav.signOut")}
        </Button>
      </div>
    </nav>
  );

  return (
    <div className="workspace-frame flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 md:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-foreground/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 start-0 w-64">{sidebar}</div>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <header dir="ltr" className="sticky top-0 z-30 flex min-h-16 items-center gap-2 border-b border-border bg-card px-3 text-foreground sm:px-5">
          <Button variant="ghost" size="icon" className="size-11 shrink-0 md:hidden" aria-label={open ? t("nav.closeMenu") : t("nav.openMenu")} onClick={() => setOpen(!open)}>
            {open ? <X /> : <Menu />}
          </Button>
          <Link to={home} aria-label="Dashboard shortcut" className="min-w-0 flex-1 truncate py-3 text-sm font-semibold hover:text-primary">{title}</Link>
          <div role="toolbar" aria-label={t("prefs.title")} className="flex shrink-0 items-center gap-0.5">
            {dealershipId && <AlertBell dealershipId={dealershipId} />}
            <PreferencesMenu section="language" />
            <PreferencesMenu section="colors" />
            <PreferencesMenu section="mode" />
          </div>
        </header>
        <main className="mx-auto max-w-7xl p-4 pb-28 md:p-8 md:pb-28">{children}</main>
      </div>
    </div>
  );
}

export function PageHeader({ title, description, action, eyebrow }: { title: string; description?: string | undefined; action?: ReactNode; eyebrow?: string }) {
  return (
    <div className="relative mb-6 overflow-hidden rounded-2xl bg-sidebar text-sidebar-accent-foreground shadow-card">
      <img src={showroom} alt="" aria-hidden width={1920} height={640} className="absolute inset-0 size-full object-cover object-right opacity-70" />
      <div className="absolute inset-0 bg-gradient-to-r from-sidebar via-sidebar/85 to-sidebar/10" />
      <div className="absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r from-sidebar-primary via-sidebar-primary/60 to-transparent" />
      <div className="relative flex flex-wrap items-end justify-between gap-4 px-5 py-6 md:px-8 md:py-8">
        <div className="min-w-0">
          {eyebrow && <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-sidebar-primary">{eyebrow}</p>}
          <h1 className="mt-1 font-display text-3xl font-extrabold md:text-4xl">{title}</h1>
          {description && <p className="mt-1 max-w-2xl text-sm text-sidebar-foreground">{description}</p>}
        </div>
        {action && <div className="text-foreground">{action}</div>}
      </div>
    </div>
  );
}

export function Denied({ message }: { message: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="max-w-md text-center">
        <h1 className="text-2xl font-bold">No access</h1>
        <p className="mt-2 text-muted-foreground">{message}</p>
        <Link to="/app" search={{ switch: true }} className="mt-4 inline-block text-primary hover:underline">Back to your workspaces</Link>
      </div>
    </div>
  );
}
