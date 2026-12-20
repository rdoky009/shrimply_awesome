import type { CozyCue } from './audioCues';

/**
 * Optional, toggleable cozy Web Audio soundscape.
 * Generates gentle procedural ambient bubbles and tactile one-shot cues with zero external audio files.
 */
class CozyAudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = false;
  private ambientTimer: number | null = null;
  private lastCueMs = new Map<CozyCue, number>();

  setEnabled(next: boolean): void {
    this.enabled = next;
    if (next) {
      this.ensureContext();
      this.startAmbientBubbles();
    } else {
      this.stopAmbientBubbles();
    }
  }

  /** Plays one optional synthesized tactile cue; no-op when sound is off or the tab is hidden. */
  playCue(cue: CozyCue): void {
    if (!this.enabled) return;
    if (typeof document !== 'undefined' && document.hidden) return;

    const nowMs = Date.now();
    const throttleMs = cue === 'scrape' ? 180 : cue === 'net' ? 70 : 0;
    const last = this.lastCueMs.get(cue) ?? 0;
    if (throttleMs > 0 && nowMs - last < throttleMs) return;
    this.lastCueMs.set(cue, nowMs);

    const ctx = this.ensureContext();
    if (!ctx) return;

    switch (cue) {
      case 'feed':
        this.playTone(ctx, 210, 95, 0.09, 'sine', 0.06);
        this.playTone(ctx, 150, 72, 0.08, 'sine', 0.035, 0.045);
        break;
      case 'net':
        this.playTone(ctx, 520, 760, 0.12, 'sine', 0.026);
        break;
      case 'scrape':
        this.playNoise(ctx, 0.045, 0.012, 1200, 900);
        break;
      case 'vial':
        this.playTone(ctx, 1040, 1040, 0.09, 'triangle', 0.022);
        this.playTone(ctx, 1480, 1480, 0.11, 'triangle', 0.018, 0.06);
        break;
      case 'pour':
        this.playNoise(ctx, 0.55, 0.028, 720, 480);
        this.playTone(ctx, 230, 185, 0.32, 'sine', 0.012);
        break;
      case 'cash':
        this.playTone(ctx, 880, 880, 0.07, 'triangle', 0.026);
        this.playTone(ctx, 1174.66, 1174.66, 0.07, 'triangle', 0.024, 0.07);
        this.playTone(ctx, 1567.98, 1567.98, 0.12, 'triangle', 0.022, 0.14);
        break;
      case 'positive':
        this.playTone(ctx, 523.25, 523.25, 0.13, 'sine', 0.022);
        this.playTone(ctx, 659.25, 659.25, 0.13, 'sine', 0.02, 0.1);
        this.playTone(ctx, 783.99, 783.99, 0.16, 'sine', 0.018, 0.2);
        break;
      case 'danger':
        this.playTone(ctx, 329.63, 329.63, 0.16, 'sine', 0.032);
        this.playTone(ctx, 261.63, 261.63, 0.2, 'sine', 0.028, 0.16);
        break;
    }
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    ctx: AudioContext,
    startFreq: number,
    endFreq: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    delaySec = 0,
  ): void {
    const start = ctx.currentTime + delaySec;
    const end = start + durationSec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), end);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + Math.min(0.02, durationSec / 3));
    gain.gain.exponentialRampToValueAtTime(0.0001, end);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    osc.stop(end + 0.01);
  }

  private playNoise(
    ctx: AudioContext,
    durationSec: number,
    volume: number,
    filterStartHz: number,
    filterEndHz: number,
  ): void {
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const start = ctx.currentTime;
    const end = start + durationSec;
    filter.frequency.setValueAtTime(filterStartHz, start);
    filter.frequency.linearRampToValueAtTime(filterEndHz, end);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    source.start(start);
    source.stop(end + 0.01);
  }

  private startAmbientBubbles(): void {
    this.stopAmbientBubbles();
    const scheduleNext = () => {
      if (!this.enabled) return;
      const delayMs = 3500 + Math.random() * 4500;
      this.ambientTimer = window.setTimeout(() => {
        if (!this.enabled) return;
        this.playSoftBubble(0.025, 360 + Math.random() * 180);
        scheduleNext();
      }, delayMs);
    };
    scheduleNext();
  }

  private stopAmbientBubbles(): void {
    if (this.ambientTimer !== null) {
      window.clearTimeout(this.ambientTimer);
      this.ambientTimer = null;
    }
  }

  private playSoftBubble(volume = 0.05, startFreq = 420): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 1.65, now + 0.11);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.13);
  }
}

export const cozyAudio = new CozyAudioEngine();
