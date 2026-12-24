import { createFileRoute } from '@tanstack/react-router';
import { EuropePreview } from '@/components/regions/RegionalPreview';
export const Route = createFileRoute('/europe')({
  head: () => ({ meta: [
    { title: 'DealerIQ Europe — Country previews · Coming soon' },
    { name: 'description', content: 'Explore planned DealerIQ European country settings. All countries are coming soon; no live services or transactions.' },
    { property: 'og:title', content: 'DealerIQ Europe · Coming soon' },
    { property: 'og:description', content: 'European country previews only. No active markets or partnerships are implied.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' },
    { name: 'robots', content: 'noindex, nofollow' },
  ] }),
  component: EuropePreview,
});
