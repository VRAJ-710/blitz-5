const MUTE_KEY = 'blitz5_muted_v1';

// Pentatonic C minor / sky-blue synth scale (Hz)
const SCALE = [261.63, 311.13, 349.23, 392.0, 466.16, 523.25, 622.25, 698.46, 783.99];

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private beatStep = 0;
  private beatTimer = 0;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      this.muted = false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : 0.42,
        this.ctx.currentTime,
        0.02
      );
    }
    if (!this.muted) {
      this.unlock();
      this.playClick();
    }
    return this.muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private getReady(): { ctx: AudioContext; out: GainNode } | null {
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') {
      return null;
    }
    return { ctx: this.ctx, out: this.masterGain };
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainLevel = 0.25,
    endFreq?: number,
    delay = 0
  ): void {
    const ready = this.getReady();
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime + delay;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainLevel, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private noise(duration: number, gainLevel = 0.14, cutoff = 1800, delay = 0): void {
    const ready = this.getReady();
    if (!ready) return;
    const { ctx, out } = ready;
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = cutoff;
    filter.Q.value = 1.1;

    const gain = ctx.createGain();
    const now = ctx.currentTime + delay;
    gain.gain.setValueAtTime(gainLevel, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  /** Lightweight tempo-reactive esports pulse during active play */
  public updateBeat(dt: number, active: boolean, speedMult: number, urgent: boolean): void {
    if (!active || this.muted) {
      this.beatTimer = 0;
      return;
    }
    const bpm = Math.min(185, 118 * (0.88 + speedMult * 0.18) + (urgent ? 18 : 0));
    const stepDur = 60 / bpm / 2; // eighth notes
    this.beatTimer -= dt;
    if (this.beatTimer <= 0) {
      this.beatTimer += stepDur;
      const s = this.beatStep % 8;
      this.beatStep++;

      // Punchy soft kick on beats 0, 4
      if (s === 0 || s === 4) {
        this.tone(110, 0.11, 'sine', 0.18, 42);
      }
      // Subtle closed hat on off-beats
      if (s % 2 === 1) {
        this.noise(0.03, urgent ? 0.055 : 0.035, 6500);
      }
      // Bass pulse following esports progression
      if (s === 0 || s === 2 || s === 5) {
        const bassNote = urgent ? 98 : s === 5 ? 77.78 : 65.41;
        this.tone(bassNote, 0.09, 'sawtooth', 0.035, bassNote * 0.98);
      }
    }
  }

  public playClick(): void {
    this.tone(540, 0.05, 'triangle', 0.18, 760);
  }

  public playIntro(): void {
    this.tone(330, 0.08, 'triangle', 0.18, 495);
    this.tone(495, 0.11, 'triangle', 0.18, 660, 0.06);
  }

  public playHit(comboStep = 0): void {
    const idx = Math.min(SCALE.length - 1, Math.max(0, comboStep));
    const f = SCALE[idx];
    this.tone(f, 0.11, 'triangle', 0.24, f * 1.18);
    this.tone(f * 2, 0.08, 'sine', 0.12);
  }

  public playCrit(): void {
    this.tone(783.99, 0.12, 'triangle', 0.28, 1046.5);
    this.tone(1046.5, 0.16, 'sine', 0.22, 1318.5, 0.045);
    this.noise(0.04, 0.09, 4200);
  }

  public playCloseCall(): void {
    this.tone(622.25, 0.09, 'sine', 0.2, 932.33);
  }

  public playFogDrop(): void {
    this.tone(180, 0.28, 'sine', 0.22, 58);
    this.noise(0.22, 0.12, 900);
  }

  public playRadarPing(): void {
    this.tone(1180, 0.12, 'sine', 0.1, 1020);
  }

  public playSlam(): void {
    this.tone(140, 0.16, 'sawtooth', 0.16, 42);
    this.noise(0.11, 0.14, 1200);
  }

  public playCountdownTick(urgent = false): void {
    this.tone(urgent ? 980 : 720, 0.055, 'square', urgent ? 0.1 : 0.06);
  }

  public playWin(combo = 1): void {
    const base = Math.min(4, Math.max(0, combo - 1));
    const f1 = SCALE[base + 2];
    const f2 = SCALE[Math.min(SCALE.length - 1, base + 4)];
    this.tone(f1, 0.11, 'triangle', 0.24);
    this.tone(f2, 0.2, 'triangle', 0.26, f2 * 1.04, 0.065);
  }

  public playFail(): void {
    this.tone(190, 0.18, 'sawtooth', 0.2, 92);
    this.tone(138, 0.24, 'square', 0.12, 65, 0.08);
    this.noise(0.16, 0.16, 700);
  }

  public playVoteStart(): void {
    this.tone(440, 0.08, 'triangle', 0.2);
    this.tone(554.37, 0.08, 'triangle', 0.2, undefined, 0.07);
    this.tone(659.25, 0.14, 'triangle', 0.22, undefined, 0.14);
  }

  public playTierUp(): void {
    this.tone(392, 0.09, 'triangle', 0.22);
    this.tone(523.25, 0.1, 'triangle', 0.22, undefined, 0.06);
    this.tone(659.25, 0.12, 'triangle', 0.24, undefined, 0.12);
    this.tone(783.99, 0.24, 'sine', 0.26, undefined, 0.18);
  }

  public playGameOver(isVictory: boolean): void {
    if (isVictory) {
      this.playTierUp();
      this.tone(1046.5, 0.42, 'sine', 0.28, 1080, 0.26);
    } else {
      this.tone(330, 0.18, 'triangle', 0.2, 290);
      this.tone(246.94, 0.22, 'triangle', 0.2, 200, 0.14);
      this.tone(164.81, 0.36, 'sawtooth', 0.16, 110, 0.3);
    }
  }
}
