export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sea: AudioNode | null = null;
  muted = false;

  unlock() {
    const w = window as Window & { webkitAudioContext?: typeof AudioContext };
    const AC = window.AudioContext || w.webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.32;
      this.master.connect(this.ctx.destination);
      this.startSea();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  resume() {
    if (this.ctx && this.ctx.state === "suspended") void this.ctx.resume();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (!this.master || !this.ctx) return;
    this.master.gain.setTargetAtTime(m ? 0 : 0.32, this.ctx.currentTime, 0.03);
  }

  play(name: string) {
    if (!this.ctx || !this.master || this.muted) return;
    const t = this.ctx.currentTime;
    switch (name) {
      case "boom": {
        const punch = 70 + Math.random() * 10;
        this.noise(t, 0.045, 2800, 0.1);
        this.tone(t, punch, 34, 0.62, "sine", 0.2);
        this.tone(t, punch * 0.5, 26, 0.75, "sine", 0.14);
        this.noise(t + 0.02, 0.4, 180, 0.09);
        this.tone(t + 0.18, 48, 30, 0.45, "sine", 0.05);
        break;
      }
      case "flak":
        this.noise(t, 0.035, 3400, 0.08);
        this.tone(t, 210, 74, 0.18, "triangle", 0.07);
        this.noise(t, 0.14, 480, 0.045);
        break;
      case "mitra":
        this.noise(t, 0.02, 2400, 0.045);
        this.noise(t + 0.045, 0.018, 1900, 0.03);
        this.tone(t, 640, 280, 0.04, "square", 0.012);
        break;
      case "torp":
        this.noise(t, 0.16, 640, 0.06);
        this.tone(t, 96, 48, 0.28, "sine", 0.05);
        break;
      case "plane":
        this.tone(t, 190, 160, 0.18, "sawtooth", 0.02);
        this.tone(t, 286, 240, 0.16, "triangle", 0.015);
        break;
      case "hit":
        this.noise(t, 0.05, 900, 0.05);
        this.tone(t, 240, 110, 0.08, "triangle", 0.04);
        break;
      case "skip":
        this.tone(t, 980, 420, 0.06, "triangle", 0.03);
        this.noise(t, 0.03, 2200, 0.02);
        break;
      case "exp":
        this.noise(t, 0.22, 160, 0.16);
        this.tone(t, 90, 28, 0.4, "sine", 0.12);
        this.noise(t + 0.05, 0.3, 90, 0.06);
        break;
      case "hurt":
        this.tone(t, 180, 70, 0.18, "triangle", 0.07);
        this.noise(t, 0.12, 260, 0.07);
        break;
      case "die":
        this.tone(t, 140, 32, 0.8, "sine", 0.12);
        this.noise(t, 0.55, 90, 0.08);
        this.tone(t + 0.05, 220, 180, 0.7, "triangle", 0.03);
        break;
      case "pickup":
        this.tone(t, 392, 392, 0.08, "triangle", 0.05);
        this.tone(t + 0.09, 523, 523, 0.14, "triangle", 0.05);
        break;
      case "level":
        this.tone(t, 262, 262, 0.1, "triangle", 0.05);
        this.tone(t + 0.11, 392, 392, 0.16, "triangle", 0.05);
        break;
      case "alarm":
        this.tone(t, 247, 247, 0.28, "sawtooth", 0.035);
        this.tone(t + 0.34, 196, 196, 0.36, "sawtooth", 0.035);
        break;
      default:
        break;
    }
  }

  private tone(
    t: number,
    f0: number,
    f1: number,
    dur: number,
    type: OscillatorType,
    gain: number,
  ) {
    if (!this.ctx || !this.master) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(t: number, dur: number, freq: number, gain: number) {
    if (!this.ctx || !this.master) return;
    const n = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  private startSea() {
    if (!this.ctx || !this.master || this.sea) return;
    const seconds = 1.5;
    const n = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 140;
    const g = this.ctx.createGain();
    g.gain.value = 0.035;
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.12;
    const swell = this.ctx.createGain();
    swell.gain.value = 0.016;
    lfo.connect(swell);
    swell.connect(g.gain);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start();
    lfo.start();
    this.sea = src;
  }
}
