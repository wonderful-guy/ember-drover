// Sound effects synthesized with the Web Audio API. No audio files.
// The AudioContext is created on the first user gesture, as browsers require.

export type SoundName = 'deliver' | 'lost' | 'flare' | 'win' | 'fail' | 'click' | 'tick';

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  muted = false;

  /** Call from a user gesture (click, key, touch). Safe to call often. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }

  play(name: SoundName, combo = 1): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || this.muted) return;
    const t = ctx.currentTime;
    switch (name) {
      case 'deliver': {
        // A bell that climbs with the combo.
        const base = 520 * Math.pow(2, (Math.min(combo, 5) - 1) * (2 / 12));
        this.tone('sine', base, t, 0.35, 0.28);
        this.tone('triangle', base * 2, t, 0.2, 0.08);
        break;
      }
      case 'lost':
        this.noiseBurst(t, 0.35, 900, 200, 0.25);
        this.tone('sine', 180, t, 0.25, 0.12, 90);
        break;
      case 'flare':
        this.noiseBurst(t, 0.3, 400, 2400, 0.18, 'bandpass');
        this.tone('sine', 220, t, 0.25, 0.1, 440);
        break;
      case 'win':
        [523, 659, 784, 1047].forEach((f, i) => this.tone('triangle', f, t + i * 0.09, 0.3, 0.2));
        break;
      case 'fail':
        this.tone('square', 330, t, 0.25, 0.06, 300);
        this.tone('square', 247, t + 0.22, 0.4, 0.06, 200);
        break;
      case 'click':
        this.tone('sine', 880, t, 0.06, 0.08);
        break;
      case 'tick':
        this.tone('sine', 1200, t, 0.05, 0.06);
        break;
    }
  }

  private tone(type: OscillatorType, freq: number, t: number, dur: number, vol: number, endFreq?: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master!);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private noiseBurst(t: number, dur: number, from: number, to: number, vol: number, type: BiquadFilterType = 'lowpass'): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(g).connect(this.master!);
    src.start(t);
    src.stop(t + dur + 0.02);
  }
}
