import { createFileRoute } from "@tanstack/react-router";
import { handlePhotoBridge } from "@/lib/inventory/photo-bridge.server";

// Machine-to-machine endpoint for the Cloudways-local bridge. Every request is Ed25519-signed, single-use and dealer-scoped.
export const Route = createFileRoute("/api/public/photos/hiline/bridge/$op")({
  server: { handlers: { POST: ({ request, params }) => handlePhotoBridge(request, params.op) } },
});
