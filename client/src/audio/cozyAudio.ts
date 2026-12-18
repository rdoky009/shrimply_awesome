/**
 * Optional, toggleable cozy Web Audio soundscape.
 * Generates gentle procedural ambient bubbles with zero external audio files.
 */
class CozyAudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = false;
  private ambientTimer: number | null = null;

  setEnabled(next: boolean): void {
    this.enabled = next;
    if (next) {
      this.ensureContext();
      this.startAmbientBubbles();
    } else {
      this.stopAmbientBubbles();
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
