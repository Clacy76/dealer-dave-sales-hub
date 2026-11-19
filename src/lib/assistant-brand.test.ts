import {describe,expect,it} from 'vitest';
import {assistantDisplayName} from './assistant-brand';
describe('dealer persona preservation',()=>{
 it('keeps the configured Sierra persona',()=>expect(assistantDisplayName('Sierra')).toBe('Sierra'));
 it('does not substitute inside a distinct dealer-specific name',()=>expect(assistantDisplayName('Dave at Richardson')).toBe('Dave at Richardson'));
});