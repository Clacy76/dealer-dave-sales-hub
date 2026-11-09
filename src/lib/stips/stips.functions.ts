import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** F&I-only decrypted download. Visibility is checked as the user under RLS; the file never goes to AI or notifications. */
export const downloadStip = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { stipId: string; acknowledgeUnscanned: boolean }) => z.object({ stipId: z.string().uuid(), acknowledgeUnscanned: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const sb = context.supabase as any;
    const { data: s, error } = await sb.from("deal_stips").select("id, dealership_id, deal_id, kind, file_path, file_mime, scan_status").eq("id", data.stipId).maybeSingle();
    if (error || !s) throw new Error("Not found.");
    const { data: mgr } = await sb.rpc("is_dealer_manager", { _u: context.userId, _d: s.dealership_id });
    if (!mgr) throw new Error("Only a manager (F&I) can open stip documents.");
    if (!s.file_path) throw new Error("No file on record (never uploaded or deleted by retention).");
    if (s.scan_status === "infected") throw new Error("This file failed a malware scan.");
    if (s.scan_status !== "clean" && !data.acknowledgeUnscanned) throw new Error("UNSCANNED");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { decryptBytes } = await import("./crypto.server");
    const dl = await supabaseAdmin.storage.from("deal-stips").download(s.file_path);
    if (dl.error || !dl.data) throw new Error("Couldn't load the file.");
    const plain = await decryptBytes(new Uint8Array(await dl.data.arrayBuffer()));
    let bin = ""; for (let i = 0; i < plain.length; i += 0x8000) bin += String.fromCharCode(...plain.subarray(i, i + 0x8000));
    await sb.from("audit_events").insert({ dealership_id: s.dealership_id, actor_id: context.userId, action: "stips.file_opened", entity: "deal_stips", entity_id: s.id, details: { deal_id: s.deal_id, kind: s.kind, scan: s.scan_status } });
    return { mime: s.file_mime as string, b64: btoa(bin) };
  });
