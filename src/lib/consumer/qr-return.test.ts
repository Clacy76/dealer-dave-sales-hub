import { describe, expect, it } from 'vitest';
import { safeQrReturn, rememberQrReturn, qrReturnLabel } from './qr-return';

describe('QR My Chats return context', () => {
  it('retains the exact normal vehicle token', () => {
    expect(safeQrReturn('/v/478afec8180147ba')).toBe('/v/478afec8180147ba');
  });
  it('retains the exact showroom, selected vehicle and website source', () => {
    expect(safeQrReturn('/talk/8024f169ea109987e14907f0eb65a5a2?v=478afec8180147ba&src=website')).toBe('/talk/8024f169ea109987e14907f0eb65a5a2?v=478afec8180147ba&src=website');
  });
  it('rejects external/deep-link substitution and private query content', () => {
    for (const path of ['https://evil.test/v/478afec8180147ba', '//evil.test/v/478afec8180147ba', '/admin', '/v/478afec8180147ba?secret=x', '/v/478afec8180147ba?email=x', '/v/478afec8180147ba#chat', '/v/478afec8180147ba?v=478afec8180147ba', '/talk/8024f169ea109987e14907f0eb65a5a2?v=invalid', '/v/478afec8180147ba?src=website&src=website', '/v/%34%37']) expect(safeQrReturn(path)).toBeNull();
  });
  it('uses only locally saved labels for that exact validated public path', () => {
    sessionStorage.clear();
    rememberQrReturn({ kind: 'vehicle', token: '478afec8180147ba' }, 'Hi Line Motors', '2018 Mercedes-Benz E 400 RWD Cabriolet');
    expect(qrReturnLabel('/v/478afec8180147ba')).toBe('2018 Mercedes-Benz E 400 RWD Cabriolet');
    expect(qrReturnLabel('/v/1111111111111111')).toBe('vehicle');
    expect(qrReturnLabel('//evil.test')).toBe('dealership');
  });
});