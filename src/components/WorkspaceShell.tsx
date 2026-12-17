import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PreferencesMenu } from "@/components/PreferencesMenu";
import { usePrefs } from "@/lib/i18n";
import { dealershipQuery, isPlatformAdminQuery } from "@/lib/queries";
import { BrandLogo, BrandIcon } from "@/components/BrandLogo";
import { ArrowLeftRight, Camera, BookOpen, LogOut, Menu, X, Gauge, Users, MessagesSquare, Calculator, Car, IdCard, GraduationCap, Printer, Settings, Plug, Landmark, LayoutDashboard, UsersRound, CircleDot, Megaphone, ShieldCheck, BellRing, BadgePercent, UserRound, Footprints } from "lucide-react";
import { AlertBell } from "@/components/alerts/AlertBell";
import { SupportHelp } from "@/components/support/SupportHelp";
import { SupportBell, useSupportRealtime } from "@/components/support/SupportBell";
import showroom from "@/assets/showroom-hero-blue.jpg";
import canvasShowroom from "@/assets/dashboard-showroom-watermark.jpg";
import { dealerBackdrop } from "@/lib/dealer-backdrops";
import { useAuth } from "@/lib/auth";
import { workspaceKey } from "@/lib/dashboard-navigation";
import { isSalesNext } from "@/lib/sales/login";
import { ViewpointSwitcher, type WorkspaceView } from "@/components/workspace/ViewpointSwitcher";
import { VIEWPOINT_LABEL, isManagementView } from "@/lib/workspace-viewpoint";
import { ACADEMY_LAUNCH_URL } from "@/lib/academy/launch";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

const ICONS: Record<string, typeof Gauge> = { "Digital Lot Traffic": Footprints, "AI Team": UsersRound, "My Day": Gauge, Overview: LayoutDashboard, Dashboard: LayoutDashboard, Leads: Users, Conversations: MessagesSquare, "Deal Desk": Calculator, "Rates & incentives": BadgePercent, "Trade-Ins": Camera, Deals: Calculator, Inventory: Car, "Inventory & Print": Printer, Print: Printer, "My Card & Profile": IdCard, Academy: GraduationCap, Settings, Team: UsersRound, Integrations: Plug, Lenders: Landmark, Marketing: Megaphone, "HarborShield 360": ShieldCheck, Finance: Landmark, "Alert Routing": BellRing };
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DashboardThemeToggle } from "@/components/tower/DashboardThemeToggle";
import { useCrmAppearance } from "@/lib/crm-appearance";
import { DashboardClock } from '@/components/tower/DashboardClock';

export type NavItem = { to: string; label: string; badge?: string | undefined };

export function WorkspaceShell({ title, subtitle, nav, children, salesperson, view }: { title: string; subtitle: string; nav: NavItem[]; children: ReactNode; salesperson?: { dealershipId: string; canManage: boolean }; /** Dealership workspaces only: the active viewpoint and the ones this person may switch to. */ view?: WorkspaceView }) {
  const [open, setOpen] = useState(false);
  const manualsDealer = /^\/[dc]\/([0-9a-f-]{36})/.exec(nav[0]?.to ?? "")?.[1];
  const manualsSearch = manualsDealer ? { d: manualsDealer } : {};
  const { pathname, searchStr } = useLocation();
  const { user } = useAuth();
  const platformAdmin = useQuery({ ...isPlatformAdminQuery(user?.id ?? ""), enabled: !!user });
  useSupportRealtime(user?.id);
  // DealerIQ's internal Sales CRM is never listed in a dealership workspace, whatever the person's other access.
  const visibleNav = nav;
  const managementView = view?.allowed.find(isManagementView);
  const toManagement = salesperson && view && managementView ? () => { view.onSelect(managementView, `/d/${salesperson.dealershipId}`); } : null;
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    const { error } = await supabase.auth.signOut();
    if (!error) await navigate({ to: "/auth", search: isSalesNext(pathname) ? { next: "/sales" } : {}, replace: true });
  }
  const home = nav.find((n) => n.label === "Dashboard")?.to ?? nav[0]?.to ?? "/dashboard";
  // Both workspace roots are dashboards (store board at /d, salesperson dashboard at /c), so both sit on the photo or wood canvas.
  const photoCanvas = /^\/(?:c|d)\/[0-9a-f-]{36}\/?$/.test(pathname);
  const dealershipId = /^\/(?:c|d)\/([0-9a-f-]{36})/.exec(pathname)?.[1];
  const backdrop = dealerBackdrop(dealershipId);
  const { t, nav: navT, setDealerPalette, prefs, update } = usePrefs();
  const style = prefs.dashboardTheme ?? "modern";
  useCrmAppearance(style);
  const dealer = useQuery({ ...dealershipQuery(dealershipId ?? ""), enabled: !!dealershipId });
  const brand = dealer.data?.brand_palette ?? null;
  useEffect(() => { if (dealer.isSuccess) setDealerPalette(brand); }, [dealer.isSuccess, brand, setDealerPalette]);
  useEffect(() => { if (user && dealershipId) { try { localStorage.setItem(workspaceKey(user.id), dealershipId); } catch { /* storage unavailable */ } } }, [user, dealershipId]);

  const sidebar = (
    <nav aria-label="Workspace" className="workspace-sidebar relative isolate flex h-full flex-col border-e border-sidebar-border bg-sidebar text-sidebar-foreground">
      <img src={showroom} alt="" aria-hidden="true" width={1920} height={640} className="workspace-sidebar-image" />
      <div className="workspace-sidebar-brand border-b border-sidebar-border px-5 py-4">
        <svg className="workspace-ribbon-curve workspace-ribbon-mobile" viewBox="0 0 240 26" preserveAspectRatio="none" aria-hidden="true">
          <path className="workspace-ribbon-fill" d="M0 0 H240 C178 0 92 20 0 20 Z" />
          <path className="workspace-ribbon-deep" d="M0 23 C92 23 178 3 240 3" />
          <path className="workspace-ribbon-light" d="M0 21 C92 21 178 1 240 1" />
        </svg>
        <div className="relative -mx-5 h-32 overflow-hidden">
          <img src={showroom} alt="" aria-hidden="true" width={1920} height={640} className="size-full object-cover object-[80%_center]" />
        </div>
        <div className="mt-4 px-1 py-2">
          <p className="truncate text-sm font-semibold text-sidebar-accent-foreground">{title}</p>
          <p className="text-[11px] uppercase tracking-wider text-sidebar-foreground">{subtitle}</p>
        </div>
      </div>
      <ul className="flex-1 space-y-0.5 overflow-y-auto p-3">
        {visibleNav.map((n) => {
          const [to, qs] = n.to.split("?") as [string, string | undefined];
          const navSearch = qs ? Object.fromEntries(new URLSearchParams(qs)) : undefined;
          const here = new URLSearchParams(searchStr);
          const qsMatch = qs ? [...new URLSearchParams(qs)].every(([k, v]) => here.get(k) === v) : !visibleNav.some((o) => o.to.startsWith(to + "?") && [...new URLSearchParams(o.to.split("?")[1])].every(([k, v]) => here.get(k) === v));
          const active = qsMatch && (pathname === to || (to !== home && to.split("/").length > 3 && pathname.startsWith(to + "/")));
          return (
            <li key={n.to}>
              {n.label === "Leads" && <p className="px-3 pb-2 pt-4 text-[10px] font-semibold uppercase text-sidebar-foreground">Customers</p>}
              {n.label === "Inventory" && <p className="px-3 pb-2 pt-4 text-[10px] font-semibold uppercase text-sidebar-foreground">Inventory & operations</p>}
              {n.label === "D.A.V.E. Agent Studio" && <p className="px-3 pb-2 pt-4 text-[10px] font-semibold uppercase text-sidebar-foreground">Outreach & administration</p>}
              <Link
                to={to}
                search={navSearch as never}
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
      {salesperson && <div className="border-t border-sidebar-border p-3 text-sm">
        <Button asChild variant="ghost" className="w-full justify-start gap-2"><a href={ACADEMY_LAUNCH_URL} target="_blank" rel="noopener noreferrer"><GraduationCap className="size-4" />DealerIQ Academy</a></Button>
      </div>}
      {!salesperson && <div className="space-y-1 border-t border-sidebar-border p-3 text-sm">
        <Button asChild variant="ghost" className="w-full justify-start gap-2"><a href={ACADEMY_LAUNCH_URL} target="_blank" rel="noopener noreferrer"><GraduationCap className="size-4" />DealerIQ Academy</a></Button>
        {dealershipId && nav.some(n => n.label === "Integrations") && <Link to="/d/$dealershipId/onboarding" params={{ dealershipId }} onClick={() => setOpen(false)} className="flex min-h-11 items-center gap-2 rounded-md px-3 py-2 hover:bg-sidebar-accent"><Plug className="size-4" /> Dealer onboarding</Link>}
        <Link to="/manuals" search={manualsSearch} className="flex min-h-11 items-center gap-2 rounded-md px-3 py-2 hover:bg-sidebar-accent">
          <BookOpen className="size-4" /> Tools &amp; Manuals
        </Link>
        <Link to="/app" search={{ switch: true }} className="flex min-h-11 items-center gap-2 rounded-md px-3 py-2 hover:bg-sidebar-accent">
          <ArrowLeftRight className="size-4" /> {t("nav.switchWorkspace")}
        </Link>
        <Button variant="ghost" onClick={signOut} className="flex w-full justify-start gap-2 rounded-md px-3 py-2 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground">
          <LogOut className="size-4" /> {t("nav.signOut")}
        </Button>
      </div>}
    </nav>
  );

  return (
    <div className="workspace-frame min-h-screen" data-crm-style={style}>
      <header dir="ltr" className="workspace-toolbar sticky top-0 z-30 flex min-h-16 items-center gap-2 px-3 sm:px-5">
        <svg className="workspace-ribbon-curve" viewBox="0 0 240 26" preserveAspectRatio="none" aria-hidden="true">
          <path className="workspace-ribbon-fill" d="M0 0 H240 C178 0 92 20 0 20 Z" />
          <path className="workspace-ribbon-deep" d="M0 23 C92 23 178 3 240 3" />
          <path className="workspace-ribbon-light" d="M0 21 C92 21 178 1 240 1" />
        </svg>
        <Button variant="ghost" size="icon" className="workspace-toolbar-control size-11 shrink-0 md:hidden" aria-label={open ? t("nav.closeMenu") : t("nav.openMenu")} onClick={() => setOpen(!open)}>
          {open ? <X /> : <Menu />}
        </Button>
        <Link to={home} aria-label="DealerIQ home" className="hidden w-[216px] shrink-0 items-center md:flex" translate="no"><BrandLogo className="h-auto w-[204px]" /></Link>
        <Link to={home} aria-label="DealerIQ home" className="flex shrink-0 items-center md:hidden" translate="no"><BrandIcon className="h-8" /></Link>
        <Link to={home} aria-label="Dashboard shortcut" className="min-w-0 flex-1 truncate py-3 text-sm font-semibold">{title}</Link>
        {view && <ViewpointSwitcher view={view} workspace={title} className="workspace-toolbar-control hidden shrink-0 border-current bg-transparent sm:inline-flex" />}
        <div role="toolbar" aria-label={t("prefs.title")} className="flex shrink-0 items-center gap-0.5">
          {<Button asChild variant="ghost" className="workspace-toolbar-control gap-2 px-2" aria-label="DealerIQ Academy"><a href={ACADEMY_LAUNCH_URL} target="_blank" rel="noopener noreferrer"><GraduationCap className="size-5"/><span className="hidden lg:inline">DealerIQ Academy</span></a></Button>}
          {dealershipId && !pathname.endsWith("/demo") && <AlertBell dealershipId={dealershipId} />}
          {dealershipId && user && !pathname.endsWith("/demo") && <SupportHelp className="workspace-toolbar-control" dealershipId={dealershipId} userId={user.id} />}
          {user && platformAdmin.data === true && <SupportBell className={cn("workspace-toolbar-control", dealershipId && "hidden sm:inline-flex")} userId={user.id} />}
          <PreferencesMenu className="workspace-toolbar-control" section="language" />
          <PreferencesMenu className="workspace-toolbar-control" section="colors" />
          <PreferencesMenu className="workspace-toolbar-control" section="mode" />
          {salesperson && <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" className="workspace-toolbar-control gap-2 px-2" aria-label="Account and workspace"><UserRound className="size-5" /><span className="hidden lg:inline">Account</span></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuLabel>{title}</DropdownMenuLabel>
              {toManagement && managementView && <DropdownMenuItem onSelect={toManagement}><LayoutDashboard />Switch to {VIEWPOINT_LABEL[managementView]} view</DropdownMenuItem>}
              <DropdownMenuItem asChild><Link to="/c/$dealershipId/profile" params={{ dealershipId: salesperson.dealershipId }}><IdCard />My Card &amp; Profile</Link></DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild><a href={ACADEMY_LAUNCH_URL} target="_blank" rel="noopener noreferrer"><GraduationCap />DealerIQ Academy</a></DropdownMenuItem>
              <DropdownMenuItem asChild><Link to="/manuals" search={manualsSearch}><BookOpen />Tools &amp; Manuals</Link></DropdownMenuItem>
              <DropdownMenuItem asChild><Link to="/app" search={{ switch: true }}><ArrowLeftRight />{t("nav.switchWorkspace")}</Link></DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => { void signOut(); }}><LogOut />{t("nav.signOut")}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>}
        </div>
      </header>
      {view && <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2 sm:hidden"><span className="min-w-0 truncate text-xs text-muted-foreground">{title}</span><ViewpointSwitcher view={view} workspace={title} className="shrink-0" /></div>}
      <div className="flex min-w-0">
      <aside className="workspace-desktop-sidebar sticky top-16 hidden w-60 shrink-0 md:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-x-0 bottom-0 top-16 z-40 md:hidden">
          <div className="absolute inset-0 bg-foreground/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 start-0 w-64">{sidebar}</div>
        </div>
      )}
      <div className={cn("min-w-0 flex-1", photoCanvas && "dashboard-photo-canvas")}>
        {photoCanvas && <div className="dashboard-canvas-photo" aria-hidden="true">
          {backdrop ? <img src={backdrop.src} alt="" width={backdrop.width} height={backdrop.height} decoding="async" fetchPriority="high" className="dealer-backdrop" /> : <img src={canvasShowroom} alt="" width={1536} height={1024} decoding="async" fetchPriority="high" />}
        </div>}
        <main className={cn("workspace-content mx-auto max-w-7xl p-4 pb-28 md:px-7 md:py-6 md:pb-28", !photoCanvas && "crm-tool-surface")}>
          <div className="crm-style-controls mb-4 flex flex-wrap items-center justify-end gap-3">{photoCanvas && <DashboardClock />}<DashboardThemeToggle value={style} onChange={(v) => update({ dashboardTheme: v })} /></div>
          {children}
        </main>
      </div>
      </div>
    </div>
  );
}

export function PageHeader({ title, description, action, eyebrow }: { title: string; description?: string | undefined; action?: ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-6 border-b border-border pb-5 text-foreground">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          {eyebrow && <p className="text-xs font-semibold text-primary">{eyebrow}</p>}
          <h1 className="mt-1 font-display text-3xl font-semibold">{title}</h1>
          {description && <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{description}</p>}
        </div>
        {action && <div className="text-foreground">{action}</div>}
      </div>
    </div>
  );
}

export function Denied({ message }: { message: ReactNode }) {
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
