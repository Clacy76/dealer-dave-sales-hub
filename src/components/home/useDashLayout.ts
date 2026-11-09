import { useEffect, useRef, useState } from "react";
import { DEFAULT_LAYOUT, normalizeLayout, type DashLayout } from "@/lib/dashboard-layout";
import { loadDashboard, saveDashboard } from "@/lib/dashboard-settings";

export function useDashLayout(userId: string, scope = "c") {
  const key = scope === "c" ? `dashLayout:v1:${userId}` : `dashLayout:v1:${scope}:${userId}`;
  const [layout, setLayout] = useState<DashLayout>(DEFAULT_LAYOUT);
  const [status, setStatus] = useState<"loading" | "saving" | "saved" | "error">("loading");
  const revision = useRef(0);
  useEffect(() => {
    let active = true;
    const version = ++revision.current;
    setStatus("loading");
    let local: DashLayout | null = null;
    try { const s = localStorage.getItem(key); if (s) local = normalizeLayout(JSON.parse(s)); } catch { /* use account copy */ }
    setLayout(local ?? DEFAULT_LAYOUT);
    void loadDashboard(userId, scope).then(async (saved) => {
      if (!active || revision.current !== version) return;
      if (saved) {
        setLayout(saved);
        try { localStorage.setItem(key, JSON.stringify(saved)); } catch { /* account copy is durable */ }
      } else if (local) {
        await saveDashboard(userId, scope, local);
      }
      if (active && revision.current === version) setStatus("saved");
    }).catch(() => { if (active && revision.current === version) setStatus("error"); });
    return () => { active = false; };
  }, [key, userId, scope]);
  const update = (l: DashLayout) => {
    const version = ++revision.current;
    const next = normalizeLayout(l);
    setLayout(next);
    setStatus("saving");
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* still save to account */ }
    void saveDashboard(userId, scope, next).then(() => {
      if (revision.current === version) setStatus("saved");
    }).catch(() => { if (revision.current === version) setStatus("error"); });
  };
  const reset = () => update(DEFAULT_LAYOUT);
  return { layout, update, reset, status };
}
