export type UiScale = 'normal' | 'large' | 'xlarge';

export function semitonesToPitchFactor(semitones: number): number {
  const clamped = Math.max(-12, Math.min(12, Number.isFinite(semitones) ? semitones : 0));
  return Math.pow(2, clamped / 12);
}

export function ratePercentToPlaybackRate(ratePercent: number): number {
  const clamped = Math.max(-50, Math.min(100, Number.isFinite(ratePercent) ? ratePercent : 0));
  return Math.max(0.5, Math.min(2.0, Number((1 + clamped / 100).toFixed(3))));
}

interface MediaElWithPitch extends HTMLAudioElement {
  webkitPreservesPitch?: boolean;
  mozPreservesPitch?: boolean;
}

class LivePitchShifter {
  readonly input: GainNode;
  readonly output: GainNode;
  private readonly dryGain: GainNode;
  private readonly wetGain: GainNode;
  private readonly modGain1: GainNode;
  private readonly modGain2: GainNode;
  private readonly delayFreq = 10;
  private readonly ctx: AudioContext;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.output = ctx.createGain();
    this.dryGain = ctx.createGain();
    this.wetGain = ctx.createGain();

    this.dryGain.gain.value = 1;
    this.wetGain.gain.value = 0;

    this.input.connect(this.dryGain);
    this.dryGain.connect(this.output);

    // Dual 180-degree out-of-phase delay taps with constant-power sin^2 crossfade
    const cycleSamples = Math.max(512, Math.round(ctx.sampleRate / this.delayFreq));
    const rampBuffer = ctx.createBuffer(1, cycleSamples, ctx.sampleRate);
    const fadeBuffer = ctx.createBuffer(1, cycleSamples, ctx.sampleRate);
    const rampData = rampBuffer.getChannelData(0);
    const fadeData = fadeBuffer.getChannelData(0);

    for (let i = 0; i < cycleSamples; i += 1) {
      const phase = i / cycleSamples;
      rampData[i] = phase - 0.5;
      const s = Math.sin(Math.PI * phase);
      fadeData[i] = s * s;
    }

    const delay1 = ctx.createDelay(0.5);
    const delay2 = ctx.createDelay(0.5);
    delay1.delayTime.value = 0.08;
    delay2.delayTime.value = 0.08;

    const fadeGain1 = ctx.createGain();
    const fadeGain2 = ctx.createGain();
    fadeGain1.gain.value = 0;
    fadeGain2.gain.value = 0;

    this.modGain1 = ctx.createGain();
    this.modGain2 = ctx.createGain();
    this.modGain1.gain.value = 0;
    this.modGain2.gain.value = 0;

    const modSrc1 = ctx.createBufferSource();
    const modSrc2 = ctx.createBufferSource();
    modSrc1.buffer = rampBuffer;
    modSrc2.buffer = rampBuffer;
    modSrc1.loop = true;
    modSrc2.loop = true;

    const fadeSrc1 = ctx.createBufferSource();
    const fadeSrc2 = ctx.createBufferSource();
    fadeSrc1.buffer = fadeBuffer;
    fadeSrc2.buffer = fadeBuffer;
    fadeSrc1.loop = true;
    fadeSrc2.loop = true;

    this.input.connect(delay1);
    this.input.connect(delay2);
    delay1.connect(fadeGain1);
    delay2.connect(fadeGain2);
    fadeGain1.connect(this.wetGain);
    fadeGain2.connect(this.wetGain);
    this.wetGain.connect(this.output);

    modSrc1.connect(this.modGain1);
    modSrc2.connect(this.modGain2);
    this.modGain1.connect(delay1.delayTime);
    this.modGain2.connect(delay2.delayTime);

    fadeSrc1.connect(fadeGain1.gain);
    fadeSrc2.connect(fadeGain2.gain);

    const now = ctx.currentTime;
    const halfCycle = 0.5 / this.delayFreq;
    modSrc1.start(now, 0);
    fadeSrc1.start(now, 0);
    modSrc2.start(now, halfCycle);
    fadeSrc2.start(now, halfCycle);
  }

  setPitchSemitones(semitones: number): void {
    const now = this.ctx.currentTime;
    if (Math.abs(semitones) < 0.05) {
      this.dryGain.gain.setTargetAtTime(1, now, 0.015);
      this.wetGain.gain.setTargetAtTime(0, now, 0.015);
      this.modGain1.gain.setTargetAtTime(0, now, 0.015);
      this.modGain2.gain.setTargetAtTime(0, now, 0.015);
      return;
    }

    const factor = semitonesToPitchFactor(semitones);
    const modDepth = (1 - factor) / this.delayFreq;
    this.dryGain.gain.setTargetAtTime(0, now, 0.015);
    this.wetGain.gain.setTargetAtTime(1, now, 0.015);
    this.modGain1.gain.setTargetAtTime(modDepth, now, 0.015);
    this.modGain2.gain.setTargetAtTime(modDepth, now, 0.015);
  }
}

interface AttachedAudioChain {
  readonly ctx: AudioContext;
  readonly shifter: LivePitchShifter;
}

const attachedChains = new WeakMap<HTMLAudioElement, AttachedAudioChain>();
let sharedRealtimeCtx: AudioContext | null = null;
let gestureUnlockRegistered = false;

function ensureGestureUnlock(): void {
  if (gestureUnlockRegistered || typeof window === 'undefined') return;
  gestureUnlockRegistered = true;
  const unlock = (): void => {
    if (sharedRealtimeCtx && sharedRealtimeCtx.state === 'suspended') {
      void sharedRealtimeCtx.resume().catch(() => {});
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

function getRealtimeContext(): AudioContext | null {
  if (typeof window === 'undefined' || typeof window.AudioContext === 'undefined') {
    return null;
  }
  ensureGestureUnlock();
  if (!sharedRealtimeCtx || sharedRealtimeCtx.state === 'closed') {
    sharedRealtimeCtx = new window.AudioContext();
  }
  if (sharedRealtimeCtx.state === 'suspended') {
    void sharedRealtimeCtx.resume().catch(() => {});
  }
  return sharedRealtimeCtx;
}

function applyPreservesPitch(audio: HTMLAudioElement): void {
  const el = audio as MediaElWithPitch;
  el.preservesPitch = true;
  el.webkitPreservesPitch = true;
  el.mozPreservesPitch = true;
}

/**
 * Attaches a live Web Audio pitch shifter + pitch-preserving playbackRate
 * controller to an HTMLAudioElement so Speed & Pitch sliders take effect
 * instantaneously while audio is playing without restarting playback.
 *
 * IMPORTANT (iOS Safari safety): When pitchSemitones is 0 and no Web Audio
 * chain is attached yet, we intentionally keep the element on its native
 * output path instead of calling createMediaElementSource(). Otherwise iOS
 * Safari mutes async-started <audio> when AudioContext is suspended.
 */
export function attachRealtimeProsody(
  audio: HTMLAudioElement | null | undefined,
  ratePercent: number,
  pitchSemitones: number
): void {
  if (!audio) return;
  applyPreservesPitch(audio);
  audio.playbackRate = ratePercentToPlaybackRate(ratePercent);

  let chain = attachedChains.get(audio);
  if (!chain) {
    if (Math.abs(pitchSemitones) < 0.05) {
      return;
    }
    const ctx = getRealtimeContext();
    if (!ctx) return;
    try {
      const source = ctx.createMediaElementSource(audio);
      const shifter = new LivePitchShifter(ctx);
      source.connect(shifter.input);
      shifter.output.connect(ctx.destination);
      chain = { ctx, shifter };
      attachedChains.set(audio, chain);
    } catch {
      // Element already routed or cross-origin restricted: playbackRate still works
      return;
    }
  }

  if (chain.ctx.state === 'suspended') {
    void chain.ctx.resume().catch(() => {});
  }
  chain.shifter.setPitchSemitones(pitchSemitones);
}

/** Updates active speed and pitch in real time on an already-playing audio element. */
export function updateRealtimeProsody(
  audio: HTMLAudioElement | null | undefined,
  ratePercent: number,
  pitchSemitones: number
): void {
  if (!audio) return;
  applyPreservesPitch(audio);
  audio.playbackRate = ratePercentToPlaybackRate(ratePercent);

  const chain = attachedChains.get(audio);
  if (chain) {
    if (chain.ctx.state === 'suspended') {
      void chain.ctx.resume().catch(() => {});
    }
    chain.shifter.setPitchSemitones(pitchSemitones);
  } else if (Math.abs(pitchSemitones) >= 0.05) {
    attachRealtimeProsody(audio, ratePercent, pitchSemitones);
  }
}
