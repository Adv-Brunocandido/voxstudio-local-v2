import { describe, expect, it } from 'vitest';
import {
  attachRealtimeProsody,
  ratePercentToPlaybackRate,
  semitonesToPitchFactor,
} from '../src/core/realtimeAudio';

describe('realtimeAudio helpers', () => {
  it('maps semitones accurately and clamps [-12, +12]', () => {
    expect(semitonesToPitchFactor(0)).toBe(1);
    expect(semitonesToPitchFactor(12)).toBe(2);
    expect(semitonesToPitchFactor(-12)).toBe(0.5);
    expect(semitonesToPitchFactor(99)).toBe(2);
    expect(semitonesToPitchFactor(-99)).toBe(0.5);
  });

  it('maps ratePercent to bounded playbackRate [0.5, 2.0]', () => {
    expect(ratePercentToPlaybackRate(0)).toBe(1);
    expect(ratePercentToPlaybackRate(-50)).toBe(0.5);
    expect(ratePercentToPlaybackRate(50)).toBe(1.5);
    expect(ratePercentToPlaybackRate(100)).toBe(2);
    expect(ratePercentToPlaybackRate(500)).toBe(2);
  });

  it('keeps native audio path without requiring AudioContext when pitch is 0 (iOS Safari safe)', () => {
    const fakeAudio = {
      playbackRate: 1,
      preservesPitch: false,
    } as unknown as HTMLAudioElement;

    attachRealtimeProsody(fakeAudio, 25, 0);
    expect(fakeAudio.playbackRate).toBe(1.25);
    expect(fakeAudio.preservesPitch).toBe(true);
  });
});
