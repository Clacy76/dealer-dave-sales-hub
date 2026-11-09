import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Lock, Upload, CheckCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { KIND_LABEL, STATUS_LABEL, type StipKind, type StipStatus } from "@/lib/stips/states";

export const Route = createFileRoute("/stips/$token")({
  head: () => ({ meta: [
    { title: "Secure document upload" }, { name: "description", content: "Upload the documents your dealership requested through a private, expiring link." },
    { property: "og:title", content: "Secure document upload" }, { property: "og:description", content: "A private, expiring upload link from your dealership." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex, nofollow" }, { name: "referrer", content: "no-referrer" },
  ] }),
  component: Portal,
});

type Item = { id: string; kind: StipKind; status: StipStatus; reason: string | null };
const CAN_UPLOAD: StipStatus[] = ["missing", "requested", "rejected"];

function Portal() {
  const { token } = Route.useParams();
  const q = useQuery({ queryKey: ["stip-portal", token], queryFn: async () => { const { data, error } = await supabase.rpc("stip_portal_view", { _token: token }); if (error) throw error; return data?.[0] ?? null; } });
  const v = q.data; const items = (v?.items ?? []) as Item[];
  return (
    <main className="mx-auto min-h-screen max-w-xl px-4 py-10">
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-primary"><Lock className="size-4" />Private upload link</p>
      {q.isLoading ? <p className="mt-6 text-muted-foreground">Loading…</p> : !v ? <p className="mt-6">This link isn't valid. Please ask your dealership for a new one.</p> : (
        <>
          <h1 className="mt-2 font-display text-3xl font-extrabold">Hi {v.customer_first_name}, {v.dealership_name} needs a few documents</h1>
          {v.link_state !== "open" ? (
            <p className="mt-4 rounded-xl border p-4">{v.link_state === "complete" ? "Thanks — everything requested has been uploaded. The dealership will review it." : "This link is no longer active. Please ask your dealership for a new one."}</p>
          ) : <p className="mt-2 text-sm text-muted-foreground">Link expires {new Date(v.expires_at).toLocaleString()}. PDF, JPG or PNG, up to 10 MB each.</p>}
          <ul className="mt-6 space-y-3">
            {items.map((it) => <ItemRow key={it.id} it={it} token={token} canUpload={v.link_state === "open" && CAN_UPLOAD.includes(it.status)} onDone={() => q.refetch()} />)}
          </ul>
          <p className="mt-8 text-xs text-muted-foreground">Your files are encrypted and only the dealership's finance staff can open them. They are not shared with anyone else, used to train AI, or sent to HarborShield. Don't upload your Social Security card. Questions? Contact {v.dealership_name} directly.</p>
        </>
      )}
    </main>
  );
}

function ItemRow({ it, token, canUpload, onDone }: { it: Item; token: string; canUpload: boolean; onDone: () => void }) {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const upload = async (file: File) => {
    setBusy(true); setErr(null);
    const fd = new FormData(); fd.set("token", token); fd.set("stip", it.id); fd.set("file", file);
    const r = await fetch("/api/public/stips/upload", { method: "POST", body: fd }).catch(() => null);
    setBusy(false);
    if (!r || !r.ok) { const j = await r?.json().catch(() => null); setErr(j?.error ?? "Upload failed. Please try again."); return; }
    onDone();
  };
  const done = !CAN_UPLOAD.includes(it.status);
  return (
    <li className="rounded-2xl border bg-card p-4 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold">{KIND_LABEL[it.kind]}</span>
        <span className="flex items-center gap-1 text-sm">{done && <CheckCircle2 className="size-4 text-kpi-green" />}{it.status === "accepted" ? "Accepted" : done ? "Received" : STATUS_LABEL[it.status] === "Rejected" ? "Please upload again" : "Needed"}</span>
      </div>
      {it.status === "rejected" && it.reason && <p className="mt-1 text-sm text-destructive">{it.reason}</p>}
      {canUpload && (
        <label className="mt-3 flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed p-3 text-sm font-semibold text-primary">
          <Upload className="size-4" />{busy ? "Uploading…" : "Choose file or take photo"}
          <input type="file" accept="application/pdf,image/jpeg,image/png" capture="environment" className="sr-only" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
        </label>
      )}
      {err && <p role="alert" className="mt-2 text-sm text-destructive">{err}</p>}
    </li>
  );
}
