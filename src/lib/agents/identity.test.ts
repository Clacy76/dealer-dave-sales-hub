import {describe,it,expect} from 'vitest';
import {assistantDisplayName} from './identity';
describe('internal assistant identity',()=>{
 it('has a clear default',()=>{expect(assistantDisplayName(undefined)).toBe('Your Assistant');expect(assistantDisplayName('')).toBe('Your Assistant');});
 it('never borrows customer Dave identity',()=>{expect(assistantDisplayName('Dave')).toBe('Your Assistant');});
 it('accepts safe future configured names',()=>{expect(assistantDisplayName(' Jackie ')).toBe('Jackie');});
 it('rejects markup and oversized names',()=>{expect(assistantDisplayName('<script>')).toBe('Your Assistant');expect(assistantDisplayName('x'.repeat(41))).toBe('Your Assistant');});
});
