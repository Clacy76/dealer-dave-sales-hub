import { afterEach, describe, expect, it, vi } from "vitest";
import { createLiveVoice } from "./use-live-voice";

afterEach(() => vi.restoreAllMocks());
describe("shared hands-free microphone lifecycle", () => {
  it("does not record before Start and stops late permission capture after End", async () => {
    const stop=vi.fn(); let resolve: (s: MediaStream)=>void=()=>{};
    const getUserMedia=vi.fn(()=>new Promise<MediaStream>(r=>{resolve=r;}));
    Object.defineProperty(navigator,"mediaDevices",{configurable:true,value:{getUserMedia}});
    const audio=document.createElement("audio"); vi.spyOn(audio,"pause").mockImplementation(()=>{});
    const events: string[]=[];
    const call=createLiveVoice({url:"ws://localhost/api/assistant-live",audio,prepareStart:async()=>({accessToken:"fixture"}),onEvent:e=>events.push(e.type)});
    expect(getUserMedia).not.toHaveBeenCalled();
    const pending=call.start(); expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(getUserMedia).toHaveBeenCalledWith({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
    call.stop(); resolve({getTracks:()=>[{stop}]} as unknown as MediaStream); await pending;
    expect(stop).toHaveBeenCalledTimes(1); expect(events).toContain("app.closed"); expect(audio.srcObject).toBeNull();
  });
  it("starting a second assistant ends the first microphone owner", async () => {
    const resolvers: ((s:MediaStream)=>void)[]=[];
    Object.defineProperty(navigator,"mediaDevices",{configurable:true,value:{getUserMedia:vi.fn(()=>new Promise<MediaStream>(r=>resolvers.push(r)))}});
    const make=()=>{const audio=document.createElement("audio");vi.spyOn(audio,"pause").mockImplementation(()=>{});return createLiveVoice({url:"ws://localhost/api/live",audio,prepareStart:async()=>({accessToken:"fixture"}),onEvent:()=>{}});};
    const first=make(), second=make(); const a=first.start(),b=second.start(); second.stop();
    const stops=[vi.fn(),vi.fn()]; resolvers.forEach((r,i)=>r({getTracks:()=>[{stop:stops[i]}]} as unknown as MediaStream)); await Promise.all([a,b]);
    expect(stops[0]).toHaveBeenCalledOnce();expect(stops[1]).toHaveBeenCalledOnce();
  });
});