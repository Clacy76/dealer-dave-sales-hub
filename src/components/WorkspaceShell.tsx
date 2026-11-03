import { Link, useLocation } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { ArrowLeftRight, LogOut, Menu, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

export type NavItem = { to: string; label: string; badge?: string | undefined };

export function WorkspaceShell({ title, subtitle, nav, children }: { title: string; subtitle: string; nav: NavItem[]; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();

  const sidebar = (
    <nav aria-label="Workspace" className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="border-b border-sidebar-border px-5 py-5">
        <span className="font-display text-lg font-extrabold text-sidebar-accent-foreground">
          Dealer<span className="text-sidebar-primary">IQ</span>
        </span>
        <p className="mt-3 truncate text-sm font-semibold text-sidebar-accent-foreground">{title}</p>
        <p className="text-xs">{subtitle}</p>
      </div>
      <ul className="flex-1 space-y-0.5 overflow-y-auto p-3">
        {nav.map((n) => {
          const active = pathname === n.to || (n.to.split("/").length > 3 && pathname.startsWith(n.to + "/"));
          return (
            <li key={n.to}>
              <Link
                to={n.to}
                onClick={() => setOpen(false)}
                className={cn(
                  "flex items-center justify-between rounded-md px-3 py-2 text-sm transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                  active && "bg-sidebar-accent font-semibold text-sidebar-accent-foreground",
                )}
              >
                {n.label}
                {n.badge && <span className="text-[10px] uppercase tracking-wide opacity-60">{n.badge}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="space-y-1 border-t border-sidebar-border p-3 text-sm">
        <Link to="/app" className="flex items-center gap-2 rounded-md px-3 py-2 hover:bg-sidebar-accent">
          <ArrowLeftRight className="size-4" /> Switch workspace
        </Link>
        <button onClick={() => supabase.auth.signOut()} className="flex w-full items-center gap-2 rounded-md px-3 py-2 hover:bg-sidebar-accent">
          <LogOut className="size-4" /> Sign out
        </button>
      </div>
    </nav>
  );

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 md:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-foreground/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-64">{sidebar}</div>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-3 border-b bg-card px-4 py-3 md:hidden">
          <button aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen(!open)}>
            {open ? <X /> : <Menu />}
          </button>
          <span className="truncate font-semibold">{title}</span>
        </div>
        <main className="mx-auto max-w-6xl p-6 md:p-10">{children}</main>
      </div>
    </div>
  );
}

export function PageHeader({ title, description, action }: { title: string; description?: string | undefined; action?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-bold">{title}</h1>
        {description && <p className="mt-1 text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function Denied({ message }: { message: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="max-w-md text-center">
        <h1 className="text-2xl font-bold">No access</h1>
        <p className="mt-2 text-muted-foreground">{message}</p>
        <Link to="/app" className="mt-4 inline-block text-primary hover:underline">Back to your workspaces</Link>
      </div>
    </div>
  );
}
