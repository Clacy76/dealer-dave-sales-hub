import { createFileRoute } from "@tanstack/react-router";
import { LIVE_FEED_INGESTION_ENABLED } from "@/lib/release-gates";
import { pushHeaderProblem, readPushBody } from "@/lib/feeds/push-body";

const json = (body: unknown, status = 200) => Response.json(body, { status });

/** Signed provider push. Headers: X-DealerIQ-Timestamp, X-DealerIQ-Signature (hex HMAC-SHA256 of "timestamp.body"), X-DealerIQ-Delivery. */
export const Route = createFileRoute("/api/public/feeds/$sourceId")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        if (!LIVE_FEED_INGESTION_ENABLED) return Response.json({ error: "Live feeds are paused pending security review." }, { status: 503, headers: { "Cache-Control": "no-store" } });
        if (!/^[0-9a-f-]{36}$/.test(params.sourceId)) return json({ error: "Not found" }, 404);
        const headerProblem = pushHeaderProblem(request.headers);
        if (headerProblem) return json({ error: headerProblem }, 401);
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { verifyWebhook } = await import("@/lib/feeds/security");
        const { loadCredential, ingest } = await import("@/lib/feeds/ingest.server");
        const { data: source } = await supabaseAdmin.from("feed_sources").select("*").eq("id", params.sourceId).maybeSingle();
        // Same response for unknown and inactive sources so ids can't be probed.
        if (!source || source.transport !== "webhook_push" || source.status !== "active") return json({ error: "Not found" }, 404);
        const { webhookSecret } = await loadCredential(supabaseAdmin, source.id);
        if (!webhookSecret) return json({ error: "Not found" }, 404);
        let body: string;
        try { body = await readPushBody(request); }
        catch (error) {
          const message = error instanceof Error ? error.message : "Invalid upload";
          return json({ error: message }, message.includes("large") ? 413 : message.includes("timed out") ? 408 : 400);
        }
        const problem = await verifyWebhook(webhookSecret, {
          timestamp: request.headers.get("x-dealeriq-timestamp"),
          signature: request.headers.get("x-dealeriq-signature"),
          delivery: request.headers.get("x-dealeriq-delivery"),
        }, body);
        if (problem) return json({ error: problem }, 401);
        const since = new Date(Date.now() - 3600_000).toISOString();
        const { count } = await supabaseAdmin.from("feed_runs").select("id", { count: "exact", head: true }).eq("source_id", source.id).gte("started_at", since);
        if ((count ?? 0) >= 60) return json({ error: "Rate limit: 60 deliveries per hour" }, 429);
        const deliveryId = request.headers.get("x-dealeriq-delivery");
        if (!deliveryId) return json({ error: "Missing delivery id" }, 401);
        const { error: replay } = await supabaseAdmin.from("feed_webhook_deliveries").insert({ source_id: source.id, delivery_id: deliveryId });
        if (replay) return json({ error: "Duplicate delivery" }, 409);
        const result = await ingest(supabaseAdmin, source, "webhook", async () => ({ text: body, contentType: request.headers.get("content-type") ?? "" }));
        return result.ok ? json({ ok: true, rows: result.rows, errors: result.errors }) : json({ ok: false, error: result.error }, 422);
      },
    },
  },
});
