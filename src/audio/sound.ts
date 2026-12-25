/**
 * Zero-dependency procedural Web Audio synthesizer for realistic billiard acoustics:
 * - Cue leather tip strike
 * - Aramith phenolic ball-to-ball clack (speed-scaled)
 * - K-55 rubber cushion & jaw thump
 * - Recessed leather pocket drop & rattle
 */
class BilliardSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastBallClackAt = 0;
  private lastRailAt = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public playCueStrike(speedMs: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const gainVal = Math.max(0.12, Math.min(0.65, speedMs / 5.2));

    // Short chalked-leather transient burst
    const bufLen = Math.floor(ctx.sampleRate * 0.028);
    const buffer = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      const env = Math.exp(-i / (ctx.sampleRate * 0.0045));
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1150, now);
    filter.Q.setValueAtTime(1.8, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(gainVal * 0.85, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

    noise.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    noise.start(now);

    // Subtle maple shaft woody body thump
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240 + speedMs * 25, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.045);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(gainVal * 0.35, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.052);
  }

  public playBallHit(impactSpeed: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastBallClackAt < 0.014) return;
    this.lastBallClackAt = now;

    const intensity = Math.max(0.06, Math.min(1.0, impactSpeed / 4.2));

    // Signature crisp phenolic resin modal ping (2.8 kHz + 4.3 kHz)
    const freqs = [2850, 4380];
    for (let i = 0; i < freqs.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqs[i] * (0.97 + Math.random() * 0.06), now);

      const g = ctx.createGain();
      g.gain.setValueAtTime(intensity * (i === 0 ? 0.36 : 0.2), now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.016);

      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.018);
    }

    // Ultra-sharp sub-millisecond impact impulse
    const bufLen = Math.floor(ctx.sampleRate * 0.008);
    const buffer = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.0012));
    }
    const click = ctx.createBufferSource();
    click.buffer = buffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1800, now);

    const cg = ctx.createGain();
    cg.gain.setValueAtTime(intensity * 0.5, now);

    click.connect(hp);
    hp.connect(cg);
    cg.connect(ctx.destination);
    click.start(now);
  }

  public playRailHit(impactSpeed: number, isJaw = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastRailAt < 0.025) return;
    this.lastRailAt = now;

    const intensity = Math.max(0.05, Math.min(0.8, impactSpeed / 3.8));
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isJaw ? 195 : 135, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.065);

    const g = ctx.createGain();
    g.gain.setValueAtTime(intensity * 0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playPocketDrop(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Two soft staggered leather-cup thumps (ball entering pocket & settling)
    const offsets = [0, 0.095];
    const pitches = [115, 88];
    const gains = [0.34, 0.22];

    for (let i = 0; i < offsets.length; i++) {
      const t = now + offsets[i];
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(pitches[i], t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.085);

      const g = ctx.createGain();
      g.gain.setValueAtTime(gains[i], t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.095);

      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.1);
    }
  }
}

export const soundEngine = new BilliardSoundEngine();
