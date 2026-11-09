import { createFileRoute } from "@tanstack/react-router";
import { handleStatus } from "@/lib/renquest/connector";

/** Renquest Command Center connector: HMAC-signed, replay-protected; see docs/renquest-connector.md. */
export const Route = createFileRoute("/api/public/renquest/status")({
  server: { handlers: { POST: async ({ request }) => {
    const { productionDeps } = await import("@/lib/renquest/store.server");
    return handleStatus(request, await productionDeps(request));
  } } },
});
