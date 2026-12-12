// ============================================================
//  Sound engine — all sounds synthesized with Web Audio API
//  (no audio files needed)
// ============================================================

export const Sound = {
  ctx: null,
  master: null,
  engineOsc: null,
  engineOsc2: null,
  engineGain: null,
  engineFilter: null,
  muted: false,

  init() {
    if (this.ctx) return;
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  },

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  },

  // ---------- Engine drone (continuous, pitch follows speed) ----------
  startEngine() {
    if (!this.ctx || this.engineOsc) return;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 400;

    // sawtooth + square for a meaty engine feel
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineOsc2.frequency.value = 27.5;

    const g2 = this.ctx.createGain();
    g2.gain.value = 0.4;

    this.engineOsc.connect(this.engineFilter);
    this.engineOsc2.connect(g2);
    g2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);

    this.engineOsc.start();
    this.engineOsc2.start();
    this.engineGain.gain.linearRampToValueAtTime(0.12, this.ctx.currentTime + 0.5);
  },

  // speed: 0..1 normalized
  updateEngine(speed) {
    if (!this.engineOsc) return;
    const t = this.ctx.currentTime;
    const gear = Math.min(5,Math.floor(speed * 6));
    const freq = 52 + gear * 10 + (speed * 6 - gear) * 68;
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.1);
    this.engineOsc2.frequency.setTargetAtTime(freq / 2, t, 0.1);
    this.engineFilter.frequency.setTargetAtTime(300 + speed * 900, t, 0.1);
    this.engineGain.gain.setTargetAtTime(0.08 + speed * 0.08, t, 0.1);
  },

  stopEngine() {
    if (!this.engineOsc) return;
    const t = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(0, t, 0.15);
    const osc = this.engineOsc, osc2 = this.engineOsc2;
    setTimeout(() => { try { osc.stop(); osc2.stop(); } catch (e) { } }, 600);
    this.engineOsc = null;
    this.engineOsc2 = null;
  },

  // ---------- One-shot helpers ----------
  blip(freq, duration, type = 'square', volume = 0.25, slideTo = null) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + duration);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + duration);
  },

  noise(duration, volume = 0.3, filterFreq = 1000) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const bufferSize = this.ctx.sampleRate * duration;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t);
  },

  // ---------- Game events ----------
  laneChange() {
    this.blip(300, 0.08, 'sine', 0.15, 500);
  },

  passCar() {
    // whoosh as an enemy car is passed
    this.noise(0.25, 0.18, 2500);
    this.blip(600, 0.15, 'sine', 0.12, 900);
  },

  crash() {
    this.noise(0.6, 0.5, 800);
    this.blip(120, 0.5, 'sawtooth', 0.4, 40);
    this.blip(80, 0.7, 'square', 0.3, 30);
  },

  startGame() {
    // little ascending arpeggio
    const notes = [262, 330, 392, 523];
    notes.forEach((f, i) => {
      setTimeout(() => this.blip(f, 0.15, 'square', 0.2), i * 90);
    });
  },

  newBest() {
    const notes = [523, 659, 784, 1047, 1319];
    notes.forEach((f, i) => {
      setTimeout(() => this.blip(f, 0.2, 'triangle', 0.25), i * 110);
    });
  },

  collect() {
    // Bright ascending chime for collecting items
    this.blip(800, 0.1, 'sine', 0.2, 1200);
    setTimeout(() => this.blip(1200, 0.15, 'sine', 0.15, 1600), 50);
  },

  nearMiss() {
    // Quick whoosh with a subtle tone
    this.noise(0.15, 0.12, 3000);
    this.blip(400, 0.1, 'sine', 0.1, 600);
  },

  levelUp() {
    // Triumphant ascending arpeggio
    const notes = [392, 494, 587, 784];
    notes.forEach((f, i) => {
      setTimeout(() => this.blip(f, 0.25, 'triangle', 0.3), i * 120);
    });
  },

  nitro() {
    // Turbo whoosh: rising noise + pitch sweep
    this.noise(0.5, 0.25, 4000);
    this.blip(200, 0.4, 'sawtooth', 0.15, 900);
  },

  oil() {
    // Slippery squelch
    this.blip(300, 0.3, 'sine', 0.2, 80);
    this.noise(0.2, 0.1, 600);
  }
};