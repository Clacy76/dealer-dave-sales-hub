import { createFileRoute } from '@tanstack/react-router';
import { UkDealPreview } from '@/components/regions/UkDeal';
export const Route = createFileRoute('/uk_/deal')({
  head: () => ({ meta: [
    { title: 'DealerIQ UK — Demo deal screen · Preview' },
    { name: 'description', content: 'Explore cash, HP, PCP and PCH on the DealerIQ UK demo deal screen. Illustrative calculation only; not a finance offer or approval.' },
    { property: 'og:title', content: 'DealerIQ UK demo deal screen · Preview' },
    { property: 'og:description', content: 'Illustrative UK figures in pounds with part-exchange. Sample vehicles only; nothing is sent or stored.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' },
    { name: 'robots', content: 'noindex, nofollow' },
  ] }),
  component: UkDealPreview,
});
