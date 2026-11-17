import { describe, expect, it } from 'vitest';
import { cameraImageRect } from './camera-geometry';
describe('visible camera geometry', () => {
  it('bounds portrait image inside a wide viewport', () => { expect(cameraImageRect(800,400,720,1280)).toEqual({left:287.5,top:0,width:225,height:400}); });
  it('bounds landscape image inside a portrait viewport', () => { expect(cameraImageRect(360,400,1280,720)).toEqual({left:0,top:98.75,width:360,height:202.5}); });
  it('recalculates when the source rotates', () => { expect(cameraImageRect(360,400,720,1280)?.width).toBe(225); expect(cameraImageRect(360,400,1280,720)?.width).toBe(360); });
  it('does not draw a guide before valid metadata', () => { expect(cameraImageRect(360,400,0,0)).toBeNull(); });
});
