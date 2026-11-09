import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/** Daily: deletes stip files past the dealer's retention period (status history and audit stay). */
export const Route = createFileRoute("/api/public/jobs/stip-retention")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data } = await supabaseAdmin.from("deal_stips").select("id, file_path").not("file_path", "is", null).lt("retention_until", new Date().toISOString()).limit(200);
        let purged = 0;
        for (const s of data ?? []) {
          const r = await supabaseAdmin.storage.from("deal-stips").remove([s.file_path!]);
          if (!r.error) { await supabaseAdmin.rpc("stip_file_purged", { _stip: s.id }); purged++; }
        }
        return Response.json({ purged });
      },
    },
  },
});
