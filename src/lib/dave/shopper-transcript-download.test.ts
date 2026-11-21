import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadShopperTranscript } from './shopper-transcript';
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();vi.useRealTimers();});
describe('phone transcript delivery',()=>{
  it('offers the current UTF-8 transcript as a file through the phone share sheet',async()=>{
    const share=vi.fn().mockResolvedValue(undefined),create=vi.fn();
    vi.stubGlobal('matchMedia',()=>({matches:true}));vi.stubGlobal('navigator',{canShare:()=>true,share});vi.stubGlobal('URL',{createObjectURL:create});
    await downloadShopperTranscript('You: Silverado\nD.A.I.V.E.: $26,998');
    const file=share.mock.calls[0]?.[0]?.files?.[0] as File | undefined;
    expect(file?.name).toBe('DAIVE-transcript.txt');expect(file?.type).toBe('text/plain;charset=utf-8');expect(file?.size).toBe(34);expect(create).not.toHaveBeenCalled();
  });
  it('falls back to browser download after an unsupported phone share, keeping the URL alive',async()=>{
    vi.useFakeTimers();const revoke=vi.fn(),click=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{});
    vi.stubGlobal('matchMedia',()=>({matches:true}));vi.stubGlobal('navigator',{canShare:()=>true,share:()=>Promise.reject(new Error('Unsupported'))});vi.stubGlobal('URL',{createObjectURL:()=> 'blob:fixture',revokeObjectURL:revoke});
    await downloadShopperTranscript('$26,998');expect(click).toHaveBeenCalledOnce();expect(revoke).not.toHaveBeenCalled();vi.advanceTimersByTime(30000);expect(revoke).toHaveBeenCalledWith('blob:fixture');
  });
  it('never triggers a second download when a shopper cancels the phone share sheet',async()=>{
    const create=vi.fn();vi.stubGlobal('matchMedia',()=>({matches:true}));vi.stubGlobal('navigator',{canShare:()=>true,share:()=>Promise.reject(new DOMException('Cancelled','AbortError'))});vi.stubGlobal('URL',{createObjectURL:create});
    await downloadShopperTranscript('$26,998');expect(create).not.toHaveBeenCalled();
  });
});