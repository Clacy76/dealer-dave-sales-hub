import { createFileRoute } from '@tanstack/react-router';
import { UkPreview } from '@/components/regions/RegionalPreview';
export const Route = createFileRoute('/uk')({
  head: () => ({ meta: [
    { title: 'DealerIQ UK — A clearer way forward · Preview' },
    { name: 'description', content: 'Explore the DealerIQ UK preview: D.A.V.E., vehicle comparisons, part-exchange and the future forecourt journey. No live UK services.' },
    { property: 'og:title', content: 'DealerIQ UK · Preview' },
    { property: 'og:description', content: 'Your next car. A clearer way forward. UK capabilities are coming soon.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' },
    { name: 'robots', content: 'noindex, nofollow' },
  ] }),
  component: UkPreview,
});
