import {act,renderHook} from '@testing-library/react';
import {afterEach,describe,expect,it,vi} from 'vitest';
import {useDaveSpeaker} from './useDaveSpeaker';
import {DEFAULT_DAVE_VOICE} from '@/lib/dave/dave-voice';
afterEach(()=>vi.unstubAllGlobals());
describe('browser voice playback signals',()=>{
 it('reports actual playback start before resuming listening',async()=>{
  let utterance: SpeechSynthesisUtterance | undefined;
  vi.stubGlobal('SpeechSynthesisUtterance',class {text:string;constructor(text:string){this.text=text;}});
  vi.stubGlobal('speechSynthesis',{cancel:vi.fn(),getVoices:()=>[],speak:(u:SpeechSynthesisUtterance)=>{utterance=u;}});
  const {result}=renderHook(()=>useDaveSpeaker(DEFAULT_DAVE_VOICE,'en'));
  const events:string[]=[];let pending:Promise<void>|undefined;
  await act(async()=>{pending=result.current.speak('Hello.',async()=>({ok:false}),()=>events.push('listen'),()=>events.push('playback'));await Promise.resolve();});
  expect(events).toEqual([]);
  await act(async()=>{utterance?.onstart?.(new Event('start') as SpeechSynthesisEvent);});
  expect(events).toEqual(['playback']);
  await act(async()=>{utterance?.onend?.(new Event('end') as SpeechSynthesisEvent);await pending;});
  expect(events).toEqual(['playback','listen']);
 });
 it('does not restart listening after interrupted playback',async()=>{
  let utterance: SpeechSynthesisUtterance | undefined;
  vi.stubGlobal('SpeechSynthesisUtterance',class {text:string;constructor(text:string){this.text=text;}});
  vi.stubGlobal('speechSynthesis',{cancel:vi.fn(),getVoices:()=>[],speak:(u:SpeechSynthesisUtterance)=>{utterance=u;}});
  const {result}=renderHook(()=>useDaveSpeaker(DEFAULT_DAVE_VOICE,'en'));const done=vi.fn();const started=vi.fn();let pending:Promise<void>|undefined;
  await act(async()=>{pending=result.current.speak('Hello.',async()=>({ok:false}),done,started);await Promise.resolve();});
  act(()=>result.current.stop());
  await act(async()=>{utterance?.onstart?.(new Event('start') as SpeechSynthesisEvent);utterance?.onend?.(new Event('end') as SpeechSynthesisEvent);await pending;});
  expect(done).not.toHaveBeenCalled();expect(started).not.toHaveBeenCalled();
 });
});