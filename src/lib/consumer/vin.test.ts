import { describe, expect, it } from 'vitest';
import { computeCheckDigit, normalizeVin, parseVpic, validateVin, vinFromScan } from './vin';

describe('VIN rules', () => {
  it('accepts a valid North American VIN with matching check digit', () => { expect(validateVin('1HGCM82633A004352')).toMatchObject({ ok: true, checkDigit: 'valid' }); expect(computeCheckDigit('1HGCM82633A004352')).toBe('3'); });
  it('rejects a wrong check digit', () => { expect(validateVin('1HGCM82643A004352')).toMatchObject({ ok: false, checkDigit: 'invalid' }); });
  it('rejects wrong length and I/O/Q', () => { expect(validateVin('1HGCM8263').ok).toBe(false); expect(validateVin('1HGCM8263OA004352').error).toMatch(/I, O or Q/); });
  it('does not require a check digit outside North America', () => { expect(validateVin('WVWZZZ1JZXW000001')).toMatchObject({ ok: true, checkDigit: 'not_applicable' }); });
  it('strips labels, spaces and the door-jamb barcode I prefix', () => { expect(normalizeVin('vin: 1hgcm 8263-3a004352')).toBe('1HGCM82633A004352'); expect(normalizeVin('I1HGCM82633A004352')).toBe('1HGCM82633A004352'); });
  it('finds a VIN inside multi-field barcode text', () => { expect(vinFromScan('ABC|1HGCM82633A004352|2019')).toBe('1HGCM82633A004352'); expect(vinFromScan('hello')).toBeNull(); });
  it('removes only a matching Code 39 Modulo-43 checksum from a scanned VIN', () => {
    expect(vinFromScan('1HGCM82633A004352S')).toBe('1HGCM82633A004352');
    expect(vinFromScan('ABC|1HGCM82633A004352S|2019')).toBe('1HGCM82633A004352');
    expect(vinFromScan('1HGCM82633A004352T')).toBeNull();
  });
  it('fills only returned fields and never invents trim', () => {
    const d = parseVpic({ ErrorCode: '0', ModelYear: '2003', Make: 'HONDA', Model: 'Accord', Trim: '', BodyClass: 'Coupe', DisplacementL: '3.0', EngineCylinders: '6' }, 'V');
    expect(d).toMatchObject({ year: '2003', make: 'Honda', model: 'Accord', trim: '', body: 'Coupe', engine: '3.0L 6-cyl', complete: true });
    expect(d.warnings.join(' ')).toMatch(/Trim was not provided/);
  });
  it('flags incomplete decodes', () => { const d = parseVpic({ ErrorCode: '1,11', ErrorText: 'Check digit error', ModelYear: '', Make: '' }, 'V'); expect(d.complete).toBe(false); expect(d.year).toBe(''); });
});
import { spokenToVin, vinGroups } from './vin';
describe('spoken VIN', () => {
  it('maps digits, letters, NATO words and doubles', () => {
    expect(spokenToVin('one H G charlie mike eight two six three three alpha zero zero four three five two')).toBe('1HGCM82633A004352');
    expect(spokenToVin('1 hotel golf C M 8 2 6 double 3 A 0 0 4 3 5 2')).toBe('1HGCM82633A004352');
  });
  it('reads back in label groups', () => { expect(vinGroups('1HGCM82633A004352')).toEqual(['1HG', 'CM826', '3', '3A', '004352']); });
});
