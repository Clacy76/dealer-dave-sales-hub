import {describe,it,expect,vi} from 'vitest';
import {createShowroomVoiceTiming} from './showroom-voice-timing';
describe('local showroom voice timing',()=>{
 it('records click to ready once without content',()=>{let clock=100;const measure=vi.fn();const t=createShowroomVoiceTiming(()=>clock,measure);t.start();clock=350;t.ready();t.ready();expect(measure.mock.calls).toEqual([['hiline.voice.click-to-listening',100,350]]);});
 it('records recognition end to playback, not transcript or claimed acoustic latency',()=>{let clock=100;const measure=vi.fn();const t=createShowroomVoiceTiming(()=>clock,measure);t.playbackStarted();t.recognitionEnded();clock=750;t.playbackStarted();t.playbackStarted();expect(measure.mock.calls).toEqual([['hiline.voice.recognition-end-to-playback',100,750]]);});
 it('drops pending timing on stop or failure',()=>{const measure=vi.fn();const t=createShowroomVoiceTiming(()=>10,measure);t.start();t.recognitionEnded();t.clear();t.ready();t.playbackStarted();expect(measure).not.toHaveBeenCalled();});
});