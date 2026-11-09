import { createFileRoute } from "@tanstack/react-router";
import { unavailableUploadResponse } from "@/lib/release-gates";

/** Intake is closed before body parsing or token/customer/storage access. */
export const Route = createFileRoute("/api/public/stips/upload")({
  server: {
    handlers: {
      POST: async () => unavailableUploadResponse(),
    },
  },
});
