/**
 * Subtle tactile rag-paper page-turn sound effect only.
 * Background ambient/rain noise generators have been completely removed
 * so audio narration plays with crystal clarity.
 */
export class SoundEffectsEngine {
  private ctx: AudioContext | null = null;
  private masterVolume = 0.85;

  public unlock(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setVolume(volume: number): void {
    this.masterVolume = Math.max(0, Math.min(1, volume));
  }

  /**
   * Plays a brief, clean rag-paper page-turn rustle on manual or automatic page flips.
   */
  public playPageFlip(volumeMultiplier = 1): void {
    const ctx = this.unlock();
    if (!ctx) return;

    const trigger = () => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const duration = 0.24;
      const sampleRate = this.ctx.sampleRate;
      const frameCount = Math.floor(sampleRate * duration);
      const buffer = this.ctx.createBuffer(1, frameCount, sampleRate);
      const data = buffer.getChannelData(0);

      let b0 = 0;
      let b1 = 0;
      for (let i = 0; i < frameCount; i++) {
        const t = i / frameCount;
        const white = Math.random() * 2 - 1;
        b0 = 0.72 * b0 + 0.28 * white;
        b1 = 0.45 * b1 + 0.55 * (white - b0);
        const mixed = b0 * 0.65 + b1 * 0.75;

        const liftEnv = Math.sin(Math.PI * Math.pow(t, 0.7));
        data[i] = Math.max(-1, Math.min(1, mixed * liftEnv * 1.6));
      }

      const source = this.ctx.createBufferSource();
      source.buffer = buffer;

      const bandpass = this.ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.setValueAtTime(1150, now);
      bandpass.frequency.exponentialRampToValueAtTime(2400, now + 0.1);
      bandpass.frequency.exponentialRampToValueAtTime(850, now + duration);
      bandpass.Q.value = 0.75;

      const gain = this.ctx.createGain();
      const targetVol = Math.min(
        0.55,
        Math.max(0.06, 0.48 * this.masterVolume * volumeMultiplier)
      );
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(targetVol, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      source.connect(bandpass);
      bandpass.connect(gain);
      gain.connect(this.ctx.destination);

      source.start(now);
      source.stop(now + duration + 0.03);
    };

    if (ctx.state === 'running') {
      trigger();
    } else {
      void ctx.resume().then(trigger).catch(() => {});
    }
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
