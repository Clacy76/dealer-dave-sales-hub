import { createFileRoute } from "@tanstack/react-router";
import { handleAccess } from "@/lib/renquest/connector";

/** Renquest Command Center connector: HMAC-signed, replay-protected; see docs/renquest-connector.md. */
export const Route = createFileRoute("/api/public/renquest/access")({
  server: { handlers: { POST: async ({ request }) => {
    const { productionDeps } = await import("@/lib/renquest/store.server");
    return handleAccess(request, await productionDeps(request));
  } } },
});
