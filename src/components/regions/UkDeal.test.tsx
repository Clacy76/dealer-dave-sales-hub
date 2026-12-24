import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('@tanstack/react-router', () => ({ Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => <a href={to} {...props}>{children}</a> }));
import { UkDealPreview } from './UkDeal';
import { UK_DEAL_DISCLAIMER } from '@/lib/uk-deal';
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const type = (label: RegExp | string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const openTab = (name: string) => { const tab = screen.getByRole('tab', { name }); fireEvent.mouseDown(tab, { button: 0 }); fireEvent.focus(tab); return screen.getByRole('tabpanel'); };

describe('UK demo deal screen', () => {
  it('is a labelled preview with synthetic cars, the disclaimer and no rate supplied', () => {
    render(<UkDealPreview />);
    expect(screen.getByText('UK PREVIEW')).toBeVisible();
    expect(screen.getAllByText(UK_DEAL_DISCLAIMER).length).toBeGreaterThan(0);
    expect(within(screen.getByRole('group', { name: 'Synthetic demonstration vehicles' })).getAllByRole('button')).toHaveLength(3);
    expect(screen.getByText(/Not real listings/)).toBeVisible();
    expect(screen.getByLabelText(/Illustrative annual interest rate/)).toHaveValue('');
    expect(screen.getByLabelText(/Optional final payment/)).toHaveValue('');
    expect(screen.queryByText(/\bAPR\b(?! and eligibility)/, { selector: 'label' })).toBeNull();
  });
  it('asks for no personal data and submits nothing', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const { container } = render(<UkDealPreview />);
    type(/Cash deposit/, '1000');
    fireEvent.click(screen.getByRole('button', { name: 'Add a fee' }));
    expect(container.querySelector('form, textarea, [type="submit"], [type="email"], [type="tel"]')).toBeNull();
    const labels = [...container.querySelectorAll('label, legend')].map(node => node.textContent ?? '').join(' | ');
    expect(labels).not.toMatch(/name|email|phone|postcode|address|birth|credit|score|income|account|national insurance|ssn/i);
    expect([...container.querySelectorAll('a')].map(a => a.getAttribute('href'))).toEqual(expect.arrayContaining(['/uk']));
    expect([...container.querySelectorAll('a')].some(a => /\/(auth|network|my-garage|take-dave|d\/|c\/)/.test(a.getAttribute('href') ?? ''))).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  it('shows cash in pounds with negative equity displayed separately', () => {
    render(<UkDealPreview />);
    type(/demonstration vehicle price/, '20000'); type(/Part-exchange valuation/, '3000'); type(/Settlement balance/, '5000');
    expect(screen.getByText('Negative equity: £2,000.00 is added to what you pay or finance.')).toBeVisible();
    expect(within(screen.getByRole('tabpanel')).getByText('Balance due on completion').nextSibling).toHaveTextContent('£22,000.00');
  });
  it('estimates HP only once the customer enters a rate, and explains bad input', () => {
    render(<UkDealPreview />);
    type(/demonstration vehicle price/, '10000'); type(/Term \(months\)/, '60');
    const panel = openTab('HP');
    expect(within(panel).getByText(/No rate is assumed or suggested/)).toBeVisible();
    expect(within(panel).queryByText(/Estimated monthly payment/)).toBeNull();
    type(/Illustrative annual interest rate/, '6');
    expect(within(panel).getByText('Estimated monthly payment × 60').nextSibling).toHaveTextContent('£193.33');
    expect(within(panel).getByText(/only after all contractual payments/)).toBeVisible();
    type(/Cash deposit/, 'lots');
    expect(within(panel).getByText('The cash deposit must be a number.')).toBeVisible();
    expect(within(panel).queryByText(/Estimated monthly payment/)).toBeNull();
  });
  it('shows both PCP outcomes from an entered final payment', () => {
    render(<UkDealPreview />);
    type(/demonstration vehicle price/, '20000'); type(/Illustrative annual interest rate/, '6'); type(/Optional final payment/, '8000');
    const panel = openTab('PCP');
    expect(within(panel).getByText('Estimated monthly payment × 48').nextSibling).toHaveTextContent('£321.82');
    expect(within(panel).getByRole('heading', { name: 'Return the car' })).toBeVisible();
    expect(within(panel).getByRole('heading', { name: 'Keep the car' })).toBeVisible();
    expect(within(panel).getByText(/subject to the agreed mileage/)).toBeVisible();
    expect(within(panel).getByText('£23,447.36')).toBeVisible();
  });
  it('never quotes PCH', () => {
    render(<UkDealPreview />);
    const panel = openTab('PCH');
    expect(within(panel).getByRole('status')).toHaveTextContent('No verified PCH quote available');
    expect(within(panel).queryByRole('button')).toBeNull();
    expect(within(panel).queryByText(/£/)).toBeNull();
    expect(within(screen.getByRole('table')).getByText('No verified PCH quote available')).toBeVisible();
  });
});
