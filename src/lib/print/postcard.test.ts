import { describe, expect, it } from 'vitest';
import { PNG } from 'pngjs';
import { PDFDocument } from 'pdf-lib';
import {
  POSTCARD_GEOMETRY, POSTCARD_LAYOUT, RICHARDSON_POSTCARD_COPY, RICHARDSON_POSTCARD_HEADLINE, RICHARDSON_SIGNAGE_DEALER, SERVICE_POSTCARD_BACK_LINES, SERVICE_POSTCARD_COPY, SERVICE_POSTCARD_HEADLINE,
  SERVICE_POSTCARD_NAME, SERVICE_POSTCARD_PLACEMENT, clayCooleyServiceLoungeDesign, handoutTemplates, isServiceSign, serviceSignPrintBlocker, servicePostcardDesign, signErrors, signPageCount, signPaper,
  signPaperChoices, signPdf, signPreset, signTemplateDefaults, signTemplateGroups, signTemplates, withSignPaper,
} from './signage';
import { servicePlacement } from '@/lib/traffic/traffic';

const vw = '/__l5e/assets-v1/11111111-1111-4111-8111-111111111111/vw.png';
const photo = '/__l5e/assets-v1/22222222-2222-4222-8222-222222222222/key-handoff.jpg';
const own = { logo: 'https://other.example/logo.png', color: '#7a1020' };
const rich = () => handoutTemplates(RICHARDSON_SIGNAGE_DEALER, 'ignored name', own, { logo: vw, pickupPhoto: photo });
const other = () => handoutTemplates('another-dealership', 'Other Motors', own, { logo: vw, pickupPhoto: photo });
const dave = { id: 'dave', kind: 'dave', approved: true, internal_dave: true };

describe('service pickup postcard', () => {
  it('gives Richardson the approved Volkswagen wording, logo and supplied photo', () => {
    const [t] = rich(); expect(rich()).toHaveLength(1);
    expect(t?.name).toBe(SERVICE_POSTCARD_NAME);
    expect(t?.design).toMatchObject({ layout: POSTCARD_LAYOUT, paper: 'postcard', dealer: 'Clay Cooley Volkswagen of Richardson', headline: RICHARDSON_POSTCARD_HEADLINE, copy: RICHARDSON_POSTCARD_COPY, brandLogo: vw, photo, cta: 'Scan when you’re ready' });
    expect(RICHARDSON_POSTCARD_HEADLINE).toBe('Service done. What’s your VW worth now?');
    expect(SERVICE_POSTCARD_BACK_LINES).toBe('Keep it.\nSell it.\nTrade it.');
    expect(signErrors(t!.design)).toEqual([]);
  });
  it('gives every other store the generic base with its own brand and nothing from Clay Cooley or Volkswagen', () => {
    for (const id of ['another-dealership', '', RICHARDSON_SIGNAGE_DEALER.toUpperCase(), `${RICHARDSON_SIGNAGE_DEALER} `]) {
      const [t] = handoutTemplates(id, 'Other Motors', own, { logo: vw, pickupPhoto: photo });
      expect(t?.design).toMatchObject({ layout: POSTCARD_LAYOUT, dealer: 'Other Motors', headline: SERVICE_POSTCARD_HEADLINE, copy: SERVICE_POSTCARD_COPY, brandLogo: own.logo, panel: '#7a1020' });
      expect(t?.design.photo).toBeUndefined();
      expect(JSON.stringify(t)).not.toMatch(/VW|Volkswagen|Clay|Cooley|vw\.png|key-handoff/i);
      expect(signErrors(t!.design)).toEqual([]);
    }
    const bare = servicePostcardDesign('Plain Motors');
    expect(bare.brandLogo).toBe(''); expect(bare.panel).toBeUndefined(); expect(signErrors(bare)).toEqual([]);
    expect(servicePostcardDesign('Bright Motors', { color: '#ffee00' }).panel).toBeUndefined();
  });
  it('is one template shown under Service and under Handouts & Marketing, and leaves the sign gallery lists untouched', () => {
    for (const [id, signs] of [[RICHARDSON_SIGNAGE_DEALER, 12], ['another-dealership', 10]] as const) {
      const list = signTemplates(id, 'Other Motors', vw, own); expect(list).toHaveLength(signs);
      expect(list.some((t) => t.design.layout === POSTCARD_LAYOUT || t.design.paper === 'postcard' || t.design.photo !== undefined)).toBe(false);
      const handouts = handoutTemplates(id, 'Other Motors', own, { logo: vw, pickupPhoto: photo });
      const groups = signTemplateGroups(list, handouts);
      expect(groups.map((g) => g.title)).toEqual(['Showroom & general', 'Service', 'Handouts & Marketing']);
      const [showroom, service, marketing] = groups;
      expect(marketing?.items).toEqual(handouts);
      expect(service?.items.at(-1)).toBe(marketing?.items[0]);
      expect((showroom?.items.length ?? 0) + (service?.items.length ?? 0) - 1).toBe(signs);
      expect(showroom?.items.every((t) => !isServiceSign(t.design))).toBe(true);
      expect(new Set(groups.flatMap((g) => g.items)).size).toBe(signs + 1);
    }
  });
  it('prints as two landscape 6 × 4 in pages and offers no other paper', async () => {
    const d = rich()[0]!.design, p = signPaper(d);
    expect([p.width, p.height]).toEqual([6, 4]); expect(signPageCount(d)).toBe(2); expect(signPageCount(signPreset())).toBe(1);
    expect(signPaperChoices(d).map((c) => c.value)).toEqual(['postcard']);
    expect(withSignPaper(d, 'letter')).toBe(d); expect(withSignPaper(d, 'five-by-seven')).toBe(d);
    const png = `data:image/png;base64,${PNG.sync.write(new PNG({ width: 3, height: 2 })).toString('base64')}`;
    const doc = await PDFDocument.load(await signPdf([png, png], d, 'TEST'));
    expect(doc.getPageCount()).toBe(2);
    for (const page of doc.getPages()) expect([page.getWidth(), page.getHeight()]).toEqual([432, 288]);
    expect((await PDFDocument.load(await signPdf(png, signPreset(), 'TEST'))).getPageCount()).toBe(1);
  });
  it('keeps the postcard paper and photo off every other sign', () => {
    const lounge = clayCooleyServiceLoungeDesign();
    expect(withSignPaper(lounge, 'postcard')).toBe(lounge); expect(withSignPaper(signPreset(), 'postcard')).toEqual(signPreset());
    expect(signPaperChoices(lounge).some((c) => c.value === 'postcard')).toBe(false); expect(signPaperChoices(signPreset()).some((c) => c.value === 'postcard')).toBe(false);
    expect(signErrors({ ...lounge, paper: 'postcard' })).toContain('Choose a supported paper size.');
    expect(signErrors({ ...signPreset(), paper: 'postcard' })).toContain('Choose a supported paper size.');
    expect(signErrors({ ...signPreset(), photo })).toContain('That photo is not available on this sign.');
    const d = rich()[0]!.design;
    expect(signErrors({ ...d, paper: 'five-by-seven' })).toContain('Choose a supported paper size.');
    const { paper: _paper, ...noPaper } = d; expect(signErrors(noPaper)).toContain('Choose a supported paper size.');
    for (const bad of ['https://images.example.com/car.jpg', 'http://localhost/x.jpg', 'data:image/png;base64,AAAA', '/__l5e/assets-v1/not-an-id/x.jpg', '//evil.example/__l5e/assets-v1/22222222-2222-4222-8222-222222222222/x.jpg'])
      expect(signErrors({ ...d, photo: bad })).toContain('That photo is not available on this sign.');
  });
  it('places the QR square at least 25 mm wide, inside the margins and clear of the button and rule, with nothing clipped', () => {
    const g = POSTCARD_GEOMETRY, page = signPaper(rich()[0]!.design), ratio = page.width / page.height;
    expect((g.qrSize / 100) * page.width * 25.4).toBeGreaterThanOrEqual(25);
    expect(g.qrX).toBeGreaterThanOrEqual(3); expect(g.qrX + g.qrSize).toBeLessThanOrEqual(97);
    const qrBottom = g.qrTop + (g.qrSize / 100) * ratio;
    expect(g.qrTop).toBeGreaterThan(0.178); expect(qrBottom).toBeLessThan(g.buttonTop);
    expect(g.buttonTop + g.buttonHeight).toBeLessThan(g.ruleTop); expect(g.ruleTop).toBeLessThan(0.97);
    expect(g.textLeft + g.textMaxWidth).toBeLessThan(g.qrX); expect(g.photoLeft).toBeGreaterThan(g.textLeft); expect(g.bandTop).toBeLessThan(1);
    // The values saved beside the design satisfy the stored sign contract, so no database change is needed to save a postcard.
    const d = rich()[0]!.design; expect(d.size).toBe('letter'); expect(d.qrY).toBeGreaterThanOrEqual(62); expect(d.qrY + d.qrSize).toBeLessThanOrEqual(97); expect(d.background).toBe(''); expect(d.logo).toBe('');
  });
  it('starts inactive on the service journey with only the approved dealership-wide D.A.V.E. destination, never a showroom fallback', () => {
    const destinations = [{ id: 'showroom', kind: 'dave', approved: true, internal_dave: false }, { id: 'pending', kind: 'dave', approved: false, internal_dave: true }, { id: 'svc', kind: 'service', approved: true, internal_dave: false }, dave];
    for (const t of [rich()[0]!, other()[0]!]) {
      expect(signTemplateDefaults(t, destinations)).toEqual({ placement: SERVICE_POSTCARD_PLACEMENT, journey: 'service', destination: 'dave', active: false });
      expect(signTemplateDefaults(t, destinations.slice(0, 3))).toEqual({ placement: SERVICE_POSTCARD_PLACEMENT, journey: 'service', destination: '', active: false });
      expect(signTemplateDefaults(t)).toMatchObject({ destination: '', active: false });
    }
  });
  it('refuses a real print until the postcard is active on the service journey with that approved destination', () => {
    const d = rich()[0]!.design;
    expect(serviceSignPrintBlocker(d, { journey: 'service', active: true, destination: dave })).toBe('');
    expect(serviceSignPrintBlocker(d, { journey: 'showroom', active: true, destination: dave })).toMatch(/Service/);
    expect(serviceSignPrintBlocker(d, { journey: 'service', active: false, destination: dave })).toMatch(/not active/);
    expect(serviceSignPrintBlocker(d, { journey: 'service', active: true, destination: null })).toMatch(/approved/);
    expect(serviceSignPrintBlocker(d, { journey: 'service', active: true, destination: { ...dave, approved: false } })).toMatch(/approved/);
    expect(serviceSignPrintBlocker(d, { journey: 'service', active: true, destination: { ...dave, internal_dave: false } })).toMatch(/never prints with a showroom/);
  });
  it('is counted as the pickup postcard placement and nothing else', () => {
    expect(servicePlacement(rich()[0]!.design.layout)).toBe('pickup_postcard');
    expect(servicePlacement(other()[0]!.design.layout)).toBe('pickup_postcard');
  });
});
