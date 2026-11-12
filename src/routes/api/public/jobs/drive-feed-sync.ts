import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/** No schedule is installed until isolated durable configuration/leases are approved. */
export const Route = createFileRoute("/api/public/jobs/drive-feed-sync")({
  server: { handlers: { POST: async ({ request }) => {
    const failure = await authenticateCronRequest(request);
    if (failure) return failure;
    return Response.json({ ran: 0, blocked: true, reason: "Drive daily ingestion awaits isolated durable source approval, atomic leases and verified folder reconciliation." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  } } },
});