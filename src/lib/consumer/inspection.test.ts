import { describe, expect, it } from 'vitest';
import { missingAreas, parseAssessment, reportText, severityCounts, sortFindings, DISCLAIMER } from './inspection';
const base = { summary: 'ok', areas: [{ area: 'tires', condition: 'some_concerns', note: 'wear' }], mechanicChecks: ['Measure tread depth'], limitations: ['Dark photo'] };
describe('inspection assessment parsing', () => {
  it('drops findings pointing at photos that were not sent', () => {
    const raw = JSON.stringify({ ...base, findings: [{ area: 'tires', title: 'Uneven wear', detail: 'x', severity: 'moderate', confidence: 'medium', photoIndex: 0 }, { area: 'body', title: 'Ghost', detail: 'x', severity: 'significant', confidence: 'high', photoIndex: 5 }] });
    const a = parseAssessment(raw, 2); expect(a.findings.map(f => f.title)).toEqual(['Uneven wear']);
  });
  it('rejects malformed model output instead of inventing a report', () => {
    expect(() => parseAssessment('{"summary":"x"}', 1)).toThrow();
    expect(() => parseAssessment(JSON.stringify({ ...base, findings: [{ area: 'body', title: 'x', detail: '', severity: 'catastrophic', confidence: 'high', photoIndex: null }] }), 1)).toThrow();
  });
  it('accepts fenced JSON and sorts by severity', () => {
    const a = parseAssessment('```json\n' + JSON.stringify({ ...base, findings: [{ area: 'body', title: 'a', detail: '', severity: 'minor', confidence: 'low', photoIndex: null }, { area: 'body', title: 'b', detail: '', severity: 'significant', confidence: 'low', photoIndex: null }] }) + '\n```', 1);
    expect(sortFindings(a.findings)[0]?.title).toBe('b'); expect(severityCounts(a)).toEqual({ info: 0, minor: 1, moderate: 0, significant: 1 });
  });
  it('lists checklist areas without photos and always includes the disclaimer in shared text', () => {
    expect(missingAreas([{ id: '1', area: 'tires', image: '', name: '' }])).not.toContain('tires');
    const text = reportText({ id: '1', createdAt: '', vehicle: { vin: '', year: '2020', make: 'Honda', model: 'Civic', trim: '', mileage: '' }, photos: [], assessment: null, assessedAt: null });
    expect(text).toContain(DISCLAIMER); expect(text).toContain('2020 Honda Civic');
  });
});
