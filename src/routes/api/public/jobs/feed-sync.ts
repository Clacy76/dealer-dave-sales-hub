import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { LIVE_FEED_INGESTION_ENABLED } from "@/lib/release-gates";

/** Scheduled pull: runs due, approved HTTPS and direct-SFTP feeds (max 5 per tick) and records each run. */
export const Route = createFileRoute("/api/public/jobs/feed-sync")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        if (!LIVE_FEED_INGESTION_ENABLED) return Response.json({ ran: 0, paused: true }, { headers: { "Cache-Control": "no-store" } });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { fetchFeed, loadCredential, ingest } = await import("@/lib/feeds/ingest.server");
        const { data: due } = await supabaseAdmin.from("feed_sources").select("*")
          .eq("status", "active").in("transport", ["https_pull", "sftp"]).lte("next_run_at", new Date().toISOString())
          .order("next_run_at").limit(5);
        const results = [];
        for (const source of due ?? []) {
          const { credential } = await loadCredential(supabaseAdmin, source.id);
          const load = async () => {
            if (source.transport !== "sftp") return fetchFeed(source, credential);
            const { fetchSftpFeed } = await import("@/lib/feeds/sftp-direct.server");
            return fetchSftpFeed(source, credential ?? "");
          };
          const r = await ingest(supabaseAdmin, source, "schedule", load);
          results.push({ id: source.id, ok: r.ok, skipped: r.skipped });
        }
        return Response.json({ ran: results.length, results });
      },
    },
  },
});
