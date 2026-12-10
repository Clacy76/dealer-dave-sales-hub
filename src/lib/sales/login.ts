import { safeDashboardNext } from "@/lib/dashboard-navigation";

export const SALES_LOGIN_PATH = "/auth?next=%2Fsales";
export const SALES_LOGIN_URL = `https://newlook.dealeriq.co${SALES_LOGIN_PATH}`;
export const isSalesNext = (next?: string | null) => /^\/sales(?:[/?#]|$)/.test(next ?? "");

export function resetRedirect(origin: string, next?: string) {
  const target = safeDashboardNext(next);
  return `${origin}/reset-password${target ? `?next=${encodeURIComponent(target)}` : ""}`;
}

/** Account creation verifies identity only; Sales access still comes from the database. */
export function salesAccountLink(email: string, signup = true) {
  return `https://newlook.dealeriq.co/auth?next=%2Fsales&mode=${signup ? "signup" : "signin"}&email=${encodeURIComponent(email)}`;
}