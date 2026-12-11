import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { transformSftpPreview } from "./sftp-transform";

export const testSftpConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ sourceId: z.string().uuid(), dealershipId: z.string().uuid(), mapping: z.record(z.string().max(100), z.string().max(200)).refine(value => Object.keys(value).length <= 100).optional() }).parse(input))
  .handler(async ({ data, context }) => {
    // RLS-visible source first; both IDs are required even for a multi-dealership reader.
    const { data: source, error } = await context.supabase.from("feed_sources").select("id,dealership_id,transport,sftp_config,mapping").eq("id", data.sourceId).eq("dealership_id", data.dealershipId).maybeSingle();
    if (error || !source || source.transport !== "sftp") throw new Error("SFTP feed not found for this dealership");
    const { data: manager } = await context.supabase.rpc("is_dealer_manager", { _u: context.userId, _d: source.dealership_id });
    if (!manager) {
      const { data: platform } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "platform_admin" });
      if (!platform || context.claims['aal'] !== "aal2") throw new Error("Only this dealership's managers or a two-step-verified platform administrator can test SFTP");
    }
    const url = process.env['SFTP_PREVIEW_URL']; const secret = process.env['SFTP_PREVIEW_SECRET'];
    if (!url || !secret) return { ok: false as const, error: "SFTP connection service is not configured. The platform owner must connect the hosted service before this test can fetch files." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: saved } = await supabaseAdmin.from("feed_source_secrets").select("credential").eq("source_id", source.id).maybeSingle();
    if (!saved?.credential) return { ok: false as const, error: "Save this dealership's SFTP password before testing." };
    const { data: audit, error: auditError } = await supabaseAdmin.from("audit_events").insert({ dealership_id: source.dealership_id, actor_id: context.userId, action: "feed.sftp_preview_requested", entity: "feed_source", entity_id: source.id, details: { read_only: true } }).select("id").single();
    if (auditError || !audit) return { ok: false as const, error: "The connection test could not be recorded. Nothing was fetched." };
    try {
      const { fetchSftpPreview } = await import("./sftp-preview.server");
      const file = await fetchSftpPreview(source, saved.credential, { url, secret });
      const preview = transformSftpPreview(file.text, data.mapping ?? (source.mapping ?? {}) as Record<string, string>);
      await supabaseAdmin.from("audit_events").insert({ dealership_id: source.dealership_id, actor_id: context.userId, action: "feed.sftp_preview_completed", entity: "feed_source", entity_id: source.id, details: { request_id: audit.id, read_only: true, bytes: file.bytes, rows: preview.totalRows, valid: preview.valid } });
      return { ok: true as const, fileName: file.fileName, bytes: file.bytes, modifiedAt: file.modifiedAt, ...preview };
    } catch (error) {
      await supabaseAdmin.from("audit_events").insert({ dealership_id: source.dealership_id, actor_id: context.userId, action: "feed.sftp_preview_failed", entity: "feed_source", entity_id: source.id, details: { request_id: audit.id, read_only: true } });
      const { SftpPreviewError } = await import("./sftp-preview.server");
      return { ok: false as const, error: error instanceof SftpPreviewError ? error.message : "SFTP connection or file preview failed. Check service approval, server host key, saved login, folder, filename and file format. No inventory was changed." };
    }
  });