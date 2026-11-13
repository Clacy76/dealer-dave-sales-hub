import { describe, expect, it } from 'vitest';
import { emptyDraft, extractVin, parseConditionNotes, progress, readinessIssues, TRADE_SHOTS } from './trade-in';

const full = () => { const d = emptyDraft('t', '2026-11-13T00:00:00Z'); d.vehicle = { ...d.vehicle, year: '2019', make: 'Honda', model: 'Accord', mileage: '61000' }; d.disclosures = { ...d.disclosures, title: 'lien', accidents: 'none' }; return d; };

describe('trade-in packet rules', () => {
  it('requires every required shot to be photographed or skipped with a reason', () => {
    const d = full(); d.photos = [{ id: '1', shot: 'front_34', image: 'x', takenAt: '' }];
    expect(progress(d).done).toBe(1);
    expect(readinessIssues(d).some(i => i.includes('more required shot'))).toBe(true);
    for (const s of TRADE_SHOTS) if (s.required && s.id !== 'front_34') d.skipped[s.id] = 'Will show the dealer in person';
    expect(progress(d).pct).toBe(100);
    expect(readinessIssues(d)).toEqual([]);
  });
  it('blank skip reasons do not count', () => { const d = full(); d.skipped.engine = '  '; expect(progress(d).done).toBe(0); });
  it('blocks sharing without title status or accident answer', () => {
    const d = full(); d.disclosures.title = ''; d.disclosures.accidents = '';
    const issues = readinessIssues(d); expect(issues).toContain('Choose title / loan status.'); expect(issues).toContain('Answer the accident history question.');
  });
  it('extracts and corrects a VIN from OCR text', () => {
    expect(extractVin('VIN 1HGCV1F3OKA012345 MFD 03/19')).toBe('1HGCV1F30KA012345');
    expect(extractVin('no vin here')).toBeNull();
  });
  it('drops out-of-range photo references from AI notes', () => {
    const n = parseConditionNotes(JSON.stringify({ summary: 's', observations: [], visibleDamage: [{ shot: 'damage', description: 'scratch', photoIndex: 9 }], odometerReading: null, warningLightsVisible: [], limitations: [] }), 2);
    expect(n.visibleDamage[0]!.photoIndex).toBeNull();
  });
});
