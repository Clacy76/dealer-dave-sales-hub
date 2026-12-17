import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { transformSftpPreview } from "./sftp-transform";

function describeTestFailure(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (/native WebSocket not found|WebSocket implementation via the transport option/i.test(message)) {
    return "SFTP connection service is not configured (missing SFTP_PREVIEW_URL / SFTP_PREVIEW_SECRET), or the app server needs a WebSocket runtime (Node 22+). Deploy scripts/sftp-relay on Cloudways, set secrets, restart. No inventory was changed.";
  }
  if (/Missing Supabase environment variable|SUPABASE_SERVICE_ROLE_KEY/i.test(message)) {
    return "Server admin access is not configured (SUPABASE_SERVICE_ROLE_KEY). The test cannot read the saved SFTP password until that secret is set.";
  }
  return message || "SFTP connection test failed unexpectedly. No inventory was changed.";
}

export const testSftpConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ sourceId: z.string().uuid(), dealershipId: z.string().uuid(), mapping: z.record(z.string().max(100), z.string().max(200)).refine(value => Object.keys(value).length <= 100).optional() }).parse(input))
  .handler(async ({ data, context }) => {
    try {
      // Node 20 has no global WebSocket; Supabase realtime may require one during auth/data calls.
      await import("@/lib/node-websocket.server");
      // RLS-visible source first; both IDs are required even for a multi-dealership reader.
      const { data: source, error } = await context.supabase.from("feed_sources").select("id,dealership_id,transport,sftp_config,mapping").eq("id", data.sourceId).eq("dealership_id", data.dealershipId).maybeSingle();
      if (error || !source || source.transport !== "sftp") return { ok: false as const, error: "SFTP feed not found for this dealership." };
      const { data: manager } = await context.supabase.rpc("is_dealer_manager", { _u: context.userId, _d: source.dealership_id });
      if (!manager) {
        const { data: platform } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "platform_admin" });
        if (!platform || context.claims['aal'] !== "aal2") return { ok: false as const, error: "Only this dealership's managers or a two-step-verified platform administrator can test SFTP." };
      }
      const url = process.env['SFTP_PREVIEW_URL']?.trim();
      const secret = process.env['SFTP_PREVIEW_SECRET']?.trim();
      // No preview bridge configured: the app's server opens SFTP itself (read-only), like any SSH-2 client.
      const direct = !url || !secret;
      let supabaseAdmin;
      try {
        ({ supabaseAdmin } = await import("@/integrations/supabase/client.server"));
        // Touch the proxy so missing service-role config fails here with a clear message.
        void supabaseAdmin.from;
      } catch (error) {
        return { ok: false as const, error: describeTestFailure(error) };
      }
      // SFTP_PREVIEW_MODE=local: the endpoint sits on the file server and reads its folder directly; no password is read or sent.
      const local = !direct && process.env['SFTP_PREVIEW_MODE']?.trim() === "local";
      let credential = "";
      if (!local) {
        const { data: saved } = await supabaseAdmin.from("feed_source_secrets").select("credential").eq("source_id", source.id).maybeSingle();
        if (!saved?.credential) return { ok: false as const, error: "Save this dealership's SFTP password before testing." };
        credential = saved.credential;
      }
      const { data: audit, error: auditError } = await supabaseAdmin.from("audit_events").insert({ dealership_id: source.dealership_id, actor_id: context.userId, action: "feed.sftp_preview_requested", entity: "feed_source", entity_id: source.id, details: { read_only: true } }).select("id").single();
      if (auditError || !audit) return { ok: false as const, error: "The connection test could not be recorded. Nothing was fetched." };
      try {
        let file: { fileName: string; bytes: number; modifiedAt: number; text: string };
        if (direct) {
          const { fetchSftpDirect, openSsh2 } = await import("./sftp-direct.server");
          file = await fetchSftpDirect(source, credential, { open: openSsh2 });
        } else {
          const { fetchSftpPreview } = await import("./sftp-preview.server");
          file = await fetchSftpPreview(source, credential, { url, secret, local });
        }
        const preview = transformSftpPreview(file.text, data.mapping ?? (source.mapping ?? {}) as Record<string, string>);
        await supabaseAdmin.from("audit_events").insert({ dealership_id: source.dealership_id, actor_id: context.userId, action: "feed.sftp_preview_completed", entity: "feed_source", entity_id: source.id, details: { request_id: audit.id, read_only: true, mode: direct ? "direct_sftp" : "https_bridge", bytes: file.bytes, rows: preview.totalRows, valid: preview.valid } });
        return { ok: true as const, fileName: file.fileName, bytes: file.bytes, modifiedAt: file.modifiedAt, ...preview };
      } catch (error) {
        await supabaseAdmin.from("audit_events").insert({ dealership_id: source.dealership_id, actor_id: context.userId, action: "feed.sftp_preview_failed", entity: "feed_source", entity_id: source.id, details: { request_id: audit.id, read_only: true, mode: direct ? "direct_sftp" : "https_bridge" } });
        const { SftpHostKeyNeeded, fingerprintLabel } = await import("./sftp-direct.server");
        if (error instanceof SftpHostKeyNeeded) {
          return { ok: false as const, hostKey: error.fingerprint, hostKeyLabel: fingerprintLabel(error.fingerprint), error: "The server answered. Confirm its identity once before the saved password is sent. Nothing was fetched." };
        }
        const { SftpPreviewError } = await import("./sftp-preview.server");
        return { ok: false as const, error: error instanceof SftpPreviewError ? error.message : "SFTP connection or file preview failed. Check service approval, server host key, saved login, folder, filename and file format. No inventory was changed." };
      }
    } catch (error) {
      return { ok: false as const, error: describeTestFailure(error) };
    }
  });
