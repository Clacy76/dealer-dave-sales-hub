import { createFileRoute } from "@tanstack/react-router";
import { handleProvisioning } from "@/lib/provisioning/handler";

/** Signed registration provisioning from the DealerIQ website; see docs/provisioning/registration-contract.md. */
export const Route = createFileRoute("/api/public/provisioning/registration")({
  server: { handlers: { POST: async ({ request }) => {
    const { productionProvisionDeps } = await import("@/lib/provisioning/store.server");
    return handleProvisioning(request, await productionProvisionDeps(request));
  } } },
});
