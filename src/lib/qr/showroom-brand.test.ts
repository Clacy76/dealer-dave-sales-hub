import {describe,expect,it} from 'vitest';
import {isRichardsonShowroom} from './showroom-brand';
describe('Richardson sign presentation scope',()=>{
 it('matches the verified Clay Cooley showroom sign',()=>expect(isRichardsonShowroom('7bd96accc2b58761d213940d0c0f29ac')).toBe(true));
 it('does not apply Volkswagen styling to HiLine or another sign',()=>{
  expect(isRichardsonShowroom('8024f169ea109987e14907f0eb65a5a2')).toBe(false);
  expect(isRichardsonShowroom('7bd96accc2b58761d213940d0c0f29ad')).toBe(false);
 });
});