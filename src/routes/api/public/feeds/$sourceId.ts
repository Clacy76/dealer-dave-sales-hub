import { createFileRoute } from "@tanstack/react-router";
import { LIVE_FEED_INGESTION_ENABLED } from "@/lib/release-gates";
import { pushHeaderProblem } from "@/lib/feeds/push-body";
import { sourceModifiedProblem, sourceModifiedIso } from "@/lib/feeds/staged";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Signed provider push -> verified private staging -> owner-reviewed full-snapshot import. */
export const Route = createFileRoute("/api/public/feeds/$sourceId")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        if (!LIVE_FEED_INGESTION_ENABLED) return json({ error: "Live feeds are paused pending isolated staging validation." }, 503);
        if (!/^[0-9a-f-]{36}$/.test(params.sourceId)) return json({ error: "Not found" }, 404);
        const headerProblem = pushHeaderProblem(request.headers) ?? sourceModifiedProblem(request.headers);
        if (headerProblem) return json({ error: headerProblem }, 401);
        const contentType = request.headers.get("content-type") ?? "";
        if (!/^(?:text\/csv|(?:application|text)\/xml)(?:\s*;\s*charset=utf-8)?$/i.test(contentType)) return json({ error: "Raw UTF-8 CSV or XML required" }, 415);

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: source } = await supabaseAdmin.from("feed_sources").select("*").eq("id", params.sourceId).maybeSingle();
        if (!source || (source.transport !== "webhook_push" && source.transport !== "sftp") || source.status !== "active" || source.import_mode !== "snapshot" || (source.format !== "csv" && source.format !== "xml")) return json({ error: "Not found" }, 404);
        const { loadCredential } = await import("@/lib/feeds/ingest.server");
        const { webhookSecret } = await loadCredential(supabaseAdmin, source.id);
        if (!webhookSecret) return json({ error: "Not found" }, 404);

        try {
          const { prepareDirectReceipt } = await import("@/lib/feeds/direct-stage.server");
          const prepared = await prepareDirectReceipt(request, { id: source.id, dealershipId: source.dealership_id, activeCredential: true }, webhookSecret, undefined, source.format);
          const { createSupabaseStagedFeedStore } = await import("@/lib/feeds/staged-supabase.server");
          const { receivePreparedReceipt } = await import("@/lib/feeds/staged-ingest.server");
          const result = await receivePreparedReceipt(prepared, sourceModifiedIso(request.headers), createSupabaseStagedFeedStore(supabaseAdmin));
          // Public callers receive a receipt state, never row contents, inventory details or validation data.
          return json({ status: result.status, receiptId: result.receiptId }, result.status === "held" || result.status === "processing" ? 202 : 200);
        } catch (error) {
          const message = error instanceof Error ? error.message : "Delivery failed";
          if (/signature|timestamp|delivery id headers/i.test(message)) return json({ error: "Authentication failed" }, 401);
          if (/Raw UTF-8/i.test(message)) return json({ error: message }, 415);
          if (/too large/i.test(message)) return json({ error: "Payload too large" }, 413);
          if (/timed out/i.test(message)) return json({ error: "Upload timed out" }, 408);
          if (/reused for different bytes|receipt identity mismatch/i.test(message)) return json({ error: "Delivery conflict" }, 409);
          return json({ error: "Delivery was not completed; retry with the same delivery id and bytes" }, 503);
        }
      },
    },
  },
});
