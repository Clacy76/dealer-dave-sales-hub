import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('@tanstack/react-router', () => ({ Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => <a href={to} {...props}>{children}</a> }));
import { UkPreview, EuropePreview } from './RegionalPreview';
import { RegionSelector } from './RegionSelector';
import { EUROPE_COUNTRIES, REGION_LINKS, UK_PROFILE, US_PROFILE } from '@/lib/region-profile';
afterEach(cleanup);
describe('Phase 1 regional presentation', () => {
  it('keeps US default and UK-specific presentation without live European markets', () => {
    expect(US_PROFILE).toMatchObject({ currency: 'USD', locale: 'en-US', distance: 'miles', status: 'existing' });
    expect(UK_PROFILE).toMatchObject({ currency: 'GBP', locale: 'en-GB', distance: 'miles', status: 'preview', terms: { postalCode: 'UK postcode', vehicleId: 'registration plate', tradeIn: 'part-exchange', lot: 'forecourt' } });
    expect(EUROPE_COUNTRIES.length).toBe(6);
    expect(EUROPE_COUNTRIES.every(c => c.status === 'coming-soon' && c.currency === 'EUR' && c.distance === 'km')).toBe(true);
    expect(REGION_LINKS.map(c => c.to)).toEqual(['/', '/uk', '/europe']);
  });
  it('defaults the accessible selector to US', () => {
    render(<RegionSelector />);
    expect(screen.getByRole('button', { name: 'Choose region, current region US' })).toHaveAttribute('aria-haspopup', 'menu');
  });
  it('uses only local preview controls for all four pathways, with no form or US transactional links', () => {
    const { container } = render(<UkPreview />);
    for (const title of ['Shop Vehicles', 'For Dealers', 'For Partners']) expect(screen.getByRole('heading', { name: title })).toBeVisible();
    const buttons = ['Ask for D.A.V.E.', 'Shop Vehicles', 'For Dealers', 'For Partners'].map(title => screen.getAllByRole('button', { name: `${title} preview` })[0]!);
    buttons.forEach(button => { fireEvent.click(button); expect(screen.getByRole('status')).toHaveTextContent('Preview only.'); expect(button).toHaveAttribute('aria-expanded', 'true'); });
    expect(container.querySelector('form, input, textarea')).toBeNull();
    expect([...container.querySelectorAll('a')].some(a => /\/(auth|network|my-garage|take-dave|d\/)/.test(a.getAttribute('href') ?? ''))).toBe(false);
    expect(screen.getByText(/No live UK inventory/)).toBeVisible();
  });
  it('keeps approved concept photography separate from HTML and discloses preview limitations', () => {
    const { container } = render(<UkPreview />);
    expect(screen.getByRole('img', { name: /Illustrative British street/ })).toHaveAttribute('fetchpriority', 'high');
    expect(screen.getByText('UK PREVIEW')).toBeVisible();
    expect(screen.getByText(/All photographs are supplied concept imagery/)).toBeVisible();
    expect(container.querySelectorAll('img')).toHaveLength(6);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Your Car.Your Terms.');
    expect(screen.getByRole('navigation', { name: 'UK preview navigation' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'How it works' })).toHaveAttribute('href', '#uk-how-it-works');
    expect(screen.getByRole('button', { name: 'Choose region, current region UK' })).toHaveAttribute('aria-haspopup', 'menu');
  });
  it('makes D.A.V.E. a scripted demo centrepiece with an obvious deal-screen entry', () => {
    const { container } = render(<UkPreview />);
    expect(screen.getByRole('heading', { name: 'Meet D.A.V.E.' })).toBeVisible();
    expect(screen.getByText('Demo · not a live chat')).toBeVisible();
    expect(screen.getByText(/nothing is sent or stored/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Can I simply pay cash?' }));
    expect(screen.getByText(/No pressure\. Take your time\./, { selector: '.uk-dave-reply' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Open the UK deal screen' })).toHaveAttribute('href', '/uk/deal');
    expect(container.querySelector('form, input, textarea, [contenteditable]')).toBeNull();
  });
  it('country choice is informational only and explicitly not live', () => {
    const { container } = render(<EuropePreview />);
    for (const country of EUROPE_COUNTRIES) {
      const button = screen.getByRole('button', { name: new RegExp(country.name) });
      fireEvent.click(button);
      expect(button).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('status')).toHaveTextContent(`${country.name} is not yet live.`);
    }
    expect(container.querySelector('form, input')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('no inventory, enrolment, enquiries or transactions');
  });
});
