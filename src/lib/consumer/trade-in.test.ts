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
    const n = parseConditionNotes(JSON.stringify({ summary: 's', observations: [], visibleDamage: [{ shot: 'closeups', description: 'scratch', photoIndex: 9 }], odometerReading: null, warningLightsVisible: [], limitations: [] }), 2);
    expect(n.visibleDamage[0]!.photoIndex).toBeNull();
  });
});

import { followUpsFor, judgeQuality, measureGray, migrateDraft, missingChecklist, parseShotCheck, ROUTE } from './trade-in';
describe('sequential walkaround', () => {
  it('has 18 required steps in the requested clockwise order', () => {
    const req = TRADE_SHOTS.filter(s => s.required).map(s => s.id);
    expect(req).toEqual(['front_34', 'front', 'tire_rf', 'passenger_side', 'tire_rr', 'rear_34', 'rear', 'tire_lr', 'driver_side', 'tire_lf', 'roof_glass', 'cabin_front', 'rear_seats', 'odometer', 'vin', 'cargo', 'engine', 'closeups']);
    expect(ROUTE).not.toContain('followup');
  });
  it('underside is optional and ground-only', () => { const u = TRADE_SHOTS.find(s => s.id === 'underside')!; expect(u.required).toBe(false); expect(u.angle).toMatch(/Never crawl/); });
  it('rejects blurry, dark and tiny photos', () => {
    expect(judgeQuality({ sharpness: 20, brightness: 120, width: 1280, height: 960 }).ok).toBe(false);
    expect(judgeQuality({ sharpness: 200, brightness: 20, width: 1280, height: 960 }).ok).toBe(false);
    expect(judgeQuality({ sharpness: 200, brightness: 120, width: 300, height: 200 }).ok).toBe(false);
    expect(judgeQuality({ sharpness: 200, brightness: 120, width: 1280, height: 960 }).ok).toBe(true);
  });
  it('a flat image measures zero sharpness; a checkerboard is sharp', () => {
    expect(measureGray(new Array(64).fill(128), 8, 8).sharpness).toBe(0);
    const cb = Array.from({ length: 64 }, (_, i) => ((i % 8) + Math.floor(i / 8)) % 2 ? 255 : 0);
    expect(measureGray(cb, 8, 8).sharpness).toBeGreaterThan(1000);
  });
  it('low-confidence concerns never become follow-up requests', () => {
    const c = parseShotCheck('{"usable":true,"issue":null,"concerns":[{"kind":"possible_rust","where":"rocker","confidence":"low"},{"kind":"possible_dent","where":"rear door","confidence":"medium"}],"followUp":"close-up"}');
    expect(c.concerns.map(x => x.kind)).toEqual(['possible_dent']);
    const f = followUpsFor({ id: 'p1', shot: 'driver_side', image: 'x', takenAt: '', check: c }, []);
    expect(f).toHaveLength(1); expect(f[0]!.prompt).toMatch(/not confirmed/);
    expect(followUpsFor({ id: 'p1', shot: 'driver_side', image: 'x', takenAt: '', check: c }, f)).toHaveLength(0);
  });
  it('open follow-ups block sending until taken or dismissed', () => {
    const d = full(); for (const s of TRADE_SHOTS) if (s.required) d.skipped[s.id] = 'Will show the dealer in person'; d.photos = [{ id: '1', shot: 'front_34', image: 'x', takenAt: '' }];
    d.followUps = [{ id: 'a', fromPhoto: '1', shot: 'front_34', kind: 'possible_dent', where: 'hood', prompt: '', status: 'open' }];
    expect(readinessIssues(d).some(i => i.includes('requested close-up'))).toBe(true);
    expect(missingChecklist(d).open).toHaveLength(1);
    d.followUps[0]!.status = 'dismissed'; expect(readinessIssues(d)).toEqual([]);
  });
  it('old drafts are upgraded to the new step ids', () => {
    const d = full(); d.photos = [{ id: '1', shot: 'dashboard' as never, image: 'x', takenAt: '' }]; d.skipped = { damage: 'Other' } as never;
    const m = migrateDraft(d); expect(m.photos[0]!.shot).toBe('odometer'); expect(m.skipped.closeups).toBe('Other');
  });
});
