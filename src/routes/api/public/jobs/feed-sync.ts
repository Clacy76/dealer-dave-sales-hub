import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/** Scheduled pull: runs due, approved HTTPS feeds (max 5 per tick) and records each run. */
export const Route = createFileRoute("/api/public/jobs/feed-sync")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { fetchFeed, loadCredential, ingest } = await import("@/lib/feeds/ingest.server");
        const { data: due } = await supabaseAdmin.from("feed_sources").select("*")
          .eq("status", "active").eq("transport", "https_pull").lte("next_run_at", new Date().toISOString())
          .order("next_run_at").limit(5);
        const results = [];
        for (const source of due ?? []) {
          const { credential } = await loadCredential(supabaseAdmin, source.id);
          const r = await ingest(supabaseAdmin, source, "schedule", () => fetchFeed(source, credential));
          results.push({ id: source.id, ok: r.ok });
        }
        return Response.json({ ran: results.length, results });
      },
    },
  },
});
