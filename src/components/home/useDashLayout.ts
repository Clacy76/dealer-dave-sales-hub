import { useEffect, useState } from "react";
import { DEFAULT_LAYOUT, normalizeLayout, type DashLayout } from "@/lib/dashboard-layout";

export function useDashLayout(userId: string, scope = "c") {
  const key = scope === "c" ? `dashLayout:v1:${userId}` : `dashLayout:v1:${scope}:${userId}`;
  const [layout, setLayout] = useState<DashLayout>(DEFAULT_LAYOUT);
  useEffect(() => { try { const s = localStorage.getItem(key); if (s) setLayout(normalizeLayout(JSON.parse(s))); } catch { /* ignore */ } }, [key]);
  const update = (l: DashLayout) => { setLayout(l); try { localStorage.setItem(key, JSON.stringify(l)); } catch { /* ignore */ } };
  const reset = () => { setLayout(DEFAULT_LAYOUT); try { localStorage.removeItem(key); } catch { /* ignore */ } };
  return { layout, update, reset };
}
