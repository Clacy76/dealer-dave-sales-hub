import { useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { alertsQuery, badgeText } from "@/lib/alerts/alerts";

type BadgeNav = Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };

export function AlertBell({ dealershipId }: { dealershipId: string }) {
  const q = useQuery(alertsQuery(dealershipId));
  const n = q.data?.unread ?? 0;
  useEffect(() => {
    // App-icon badge only where the browser/OS supports it (installed apps); the in-app count is always shown.
    const nav = navigator as BadgeNav;
    if (n > 0) nav.setAppBadge?.(n).catch(() => {}); else nav.clearAppBadge?.().catch(() => {});
  }, [n]);
  return (
    <Link to="/c/$dealershipId" params={{ dealershipId }} hash="panel-alerts" aria-label={n ? `Alerts, ${n} unread` : "Alerts, none unread"}
      className="relative grid size-9 place-items-center rounded-lg hover:bg-sidebar-accent">
      <Bell className="size-5" />
      {n > 0 && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-destructive px-1 text-center text-[10px] font-bold leading-5 text-destructive-foreground">{badgeText(n)}</span>}
    </Link>
  );
}
