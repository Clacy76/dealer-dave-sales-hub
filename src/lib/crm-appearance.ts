import { useLayoutEffect } from "react";
import type { DashboardTheme } from "./ui-prefs";

/** The shared CRM shell owns the skin, including body-mounted portals. */
export function applyCrmAppearance(root: HTMLElement, style: DashboardTheme) {
  root.setAttribute("data-dash-style", style);
  return () => root.removeAttribute("data-dash-style");
}

export function useCrmAppearance(style: DashboardTheme) {
  useLayoutEffect(() => applyCrmAppearance(document.documentElement, style), [style]);
}