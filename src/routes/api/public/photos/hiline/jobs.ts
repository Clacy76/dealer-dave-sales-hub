import { createFileRoute } from "@tanstack/react-router";
import { handlePhotoIntake } from "@/lib/inventory/photo-ingestion.server";

export const Route = createFileRoute("/api/public/photos/hiline/jobs")({
  server: { handlers: { POST: ({ request }) => handlePhotoIntake(request, "jobs") } },
});