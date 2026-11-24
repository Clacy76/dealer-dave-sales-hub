import { describe, expect, it } from 'vitest';
import { WEBSITE_EMBEDS, validateEmbeds, websiteEmbed, embedForOriginDealer, trustedWebsiteMessage, embedChatUrl, type WebsiteEmbed } from './website-embed';
// Synthetic fixtures only: not real VW Richardson website/sign values.
const VW = 'aaaaaaaa-0000-4000-8000-000000000001', ROOF2 = 'aaaaaaaa-0000-4000-8000-000000000002';
const fixtures: WebsiteEmbed[] = [
  ...WEBSITE_EMBEDS,
  { slug: 'vw-richardson-test', dealer: VW, dealerName: 'Clay Cooley Volkswagen of Richardson', origins: ['https://group.example.test'], sign: 'a'.repeat(32), languages: ['en', 'es'] },
  { slug: 'second-rooftop-test', dealer: ROOF2, dealerName: 'Second Rooftop', origins: ['https://group.example.test'], sign: 'b'.repeat(32), languages: ['en'] },
];
const msg = (dealer: string, vin = '3GCUYEED9KG199745') => ({ type: 'dealeriq:website-context', dealer, vin });

describe('multi-store website embeds', () => {
  it('live config and fixtures are valid', () => { expect(validateEmbeds(WEBSITE_EMBEDS)).toEqual([]); expect(validateEmbeds(fixtures)).toEqual([]); });
  it('keeps the legacy Hi Line URL values', () => {
    const h = websiteEmbed('hiline');
    expect(h?.origins).toEqual(['https://www.hilinemotorsinc.com']); expect(h?.sign).toBe('8024f169ea109987e14907f0eb65a5a2');
    expect(embedChatUrl(h!)).toBe('https://newlook.dealeriq.co/talk/8024f169ea109987e14907f0eb65a5a2?src=website');
  });
  it('accepts Hi Line only from its own site and dealer', () => {
    expect(trustedWebsiteMessage('https://www.hilinemotorsinc.com', msg('18e41ad9-fe06-407b-9533-d02c7c1830b9'), 'hiline', fixtures)).toEqual({ vin: '3GCUYEED9KG199745' });
    expect(trustedWebsiteMessage('https://evil.example', msg('18e41ad9-fe06-407b-9533-d02c7c1830b9'), 'hiline', fixtures)).toBeNull();
    expect(trustedWebsiteMessage('http://www.hilinemotorsinc.com', msg('18e41ad9-fe06-407b-9533-d02c7c1830b9'), 'hiline', fixtures)).toBeNull();
  });
  it('denies cross-store context on a shared group website', () => {
    expect(trustedWebsiteMessage('https://group.example.test', msg(VW), 'vw-richardson-test', fixtures)).not.toBeNull();
    expect(trustedWebsiteMessage('https://group.example.test', msg(ROOF2), 'vw-richardson-test', fixtures)).toBeNull();
    expect(trustedWebsiteMessage('https://group.example.test', msg(VW), 'hiline', fixtures)).toBeNull();
    expect(trustedWebsiteMessage('https://www.hilinemotorsinc.com', msg('18e41ad9-fe06-407b-9533-d02c7c1830b9'), 'vw-richardson-test', fixtures)).toBeNull();
  });
  it('routes each rooftop to its own sign on the same origin', () => {
    expect(embedForOriginDealer('https://group.example.test', ROOF2, fixtures)?.sign).toBe('b'.repeat(32));
    expect(embedForOriginDealer('https://group.example.test', 'unknown', fixtures)).toBeNull();
  });
  it('rejects unsafe or ambiguous configuration', () => {
    const bad = (e: Partial<WebsiteEmbed>) => validateEmbeds([{ ...fixtures[1]!, ...e }]);
    expect(bad({ origins: ['http://x.example'] })).not.toEqual([]);
    expect(bad({ origins: ['https://*.example'] })).not.toEqual([]);
    expect(bad({ origins: ['https://x.example/path'] })).not.toEqual([]);
    expect(bad({ origins: [] })).not.toEqual([]);
    expect(validateEmbeds([fixtures[1]!, { ...fixtures[2]!, sign: fixtures[1]!.sign }])).not.toEqual([]);
  });
  it('unknown store has no embed', () => { expect(websiteEmbed('vw-richardson')).toBeNull(); });
});
