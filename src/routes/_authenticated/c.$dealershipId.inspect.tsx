import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { InspectPage } from '@/components/workspace/InspectPage';

export const Route = createFileRoute('/_authenticated/c/$dealershipId/inspect')({
  validateSearch: z.object({ mode: z.enum(['inspect', 'auction']).optional(), vehicleId: z.string().uuid().optional(), tradeInId: z.string().uuid().optional() }),
  head: () => ({ meta: [{ title: 'Inspect Vehicle — DealerIQ' }, { name: 'description', content: 'Guided dealership vehicle inspection and auction evaluation.' }, { property: 'og:title', content: 'Inspect Vehicle — DealerIQ' }, { property: 'og:description', content: 'Dealership-private guided inspections.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }] }),
  component: SalespersonInspect,
});

function SalespersonInspect() {
  const { dealershipId } = Route.useParams();
  return <InspectPage dealershipId={dealershipId} search={Route.useSearch()} />;
}
