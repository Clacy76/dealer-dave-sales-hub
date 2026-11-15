import { createFileRoute } from '@tanstack/react-router';
import { handlePhotoIntake } from '@/lib/inventory/photo-ingestion.server';

export const Route = createFileRoute('/api/public/photos/hiline/source')({
  server: { handlers: { POST: ({ request }) => handlePhotoIntake(request, 'source') } },
});