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
  wind: null,
  windGain: null,
  windFilter: null,
  gear: 0,
  musicGain: null,
  musicTimer: null,
  muted: false,

  init() {
    if (this.ctx) return;
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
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

  // Looping white noise shared by wind and percussion
  noiseBuffer() {
    if (this._noise) return this._noise;
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return (this._noise = buf);
  },

  // ---------- Engine (geared pitch) + wind ----------
  startEngine() {
    if (!this.ctx || this.engineOsc) return;
    const ctx = this.ctx;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 400;

    // sawtooth + square for a meaty engine feel
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 50;
    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineOsc2.frequency.value = 25;
    const g2 = ctx.createGain();
    g2.gain.value = 0.4;

    this.engineOsc.connect(this.engineFilter);
    this.engineOsc2.connect(g2);
    g2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);

    this.wind = ctx.createBufferSource();
    this.wind.buffer = this.noiseBuffer();
    this.wind.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.Q.value = 0.6;
    this.windFilter.frequency.value = 500;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    this.wind.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master);

    this.engineOsc.start();
    this.engineOsc2.start();
    this.wind.start();
    this.gear = 0;
    this.engineGain.gain.setTargetAtTime(0.07, ctx.currentTime, 0.2);
  },

  // speed: 0..1 normalized. Revs climb within a gear and drop on each shift.
  updateEngine(speed, boost = false) {
    if (!this.engineOsc) return;
    const t = this.ctx.currentTime;
    const gears = [0, 0.16, 0.3, 0.45, 0.62, 1.05];
    let g = this.gear;
    while (g < gears.length - 2 && speed > gears[g + 1]) g++;
    while (g > 0 && speed < gears[g] - 0.025) g--; // hysteresis: no gear hunting
    const shifted = g !== this.gear;
    this.gear = g;
    const rpm = Math.max(0, (speed - gears[g]) / (gears[g + 1] - gears[g]));
    const freq = 58 + g * 7 + rpm * 72 + (boost ? 14 : 0);
    const glide = shifted ? 0.05 : 0.08;
    this.engineOsc.frequency.setTargetAtTime(freq, t, glide);
    this.engineOsc2.frequency.setTargetAtTime(freq / 2, t, glide);
    this.engineFilter.frequency.setTargetAtTime(320 + rpm * 420 + speed * 600 + (boost ? 500 : 0), t, 0.08);
    this.engineGain.gain.setTargetAtTime(shifted ? 0.04 : 0.075 + rpm * 0.035 + speed * 0.03, t, shifted ? 0.02 : 0.12);
    this.windGain.gain.setTargetAtTime(speed * speed * 0.22, t, 0.2);
    this.windFilter.frequency.setTargetAtTime(400 + speed * 1500, t, 0.2);
  },

  stopEngine() {
    if (!this.engineOsc) return;
    const t = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(0, t, 0.12);
    this.windGain.gain.setTargetAtTime(0, t, 0.12);
    for (const n of [this.engineOsc, this.engineOsc2, this.wind]) n.stop(t + 0.7);
    this.engineOsc = this.engineOsc2 = this.wind = null;
  },

  // ---------- Generative synthwave loop ----------
  // A short look-ahead scheduler queues 16th notes on the audio clock.
  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.34;
    this.musicGain.connect(this.master);
    this.step = this.step || 0;
    this.nextNote = this.ctx.currentTime + 0.1;
    this.musicTimer = setInterval(() => {
      // skip ahead instead of bursting if the timer was throttled
      if (this.nextNote < this.ctx.currentTime) this.nextNote = this.ctx.currentTime + 0.05;
      while (this.nextNote < this.ctx.currentTime + 0.25) {
        this.musicStep(this.step, this.nextNote);
        this.step = (this.step + 1) % 128;
        this.nextNote += 60 / 108 / 4;
      }
    }, 70);
  },

  stopMusic() {
    if (!this.musicTimer) return;
    clearInterval(this.musicTimer);
    this.musicTimer = null;
    const g = this.musicGain;
    g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
    setTimeout(() => g.disconnect(), 1500);
  },

  musicStep(step, t) {
    // Am – F – C – G, two bars each
    const chords = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
    const chord = chords[Math.floor(step / 32)];
    const s = step % 16;
    const hz = n => 440 * Math.pow(2, (n - 69) / 12);

    this.note(hz(chord[0] - 24 + (s % 4 === 2 ? 12 : 0)), t, 0.13, 'sawtooth', 0.34, 520);       // bass
    if (step >= 64 || s % 2 === 0) {
      const arp = [0, 1, 2, 1, 0, 2, 1, 2][s % 8];
      this.note(hz(chord[arp] + 12), t, 0.16, 'square', 0.07, 2200);                             // arpeggio
    }
    if (step % 32 === 0) for (const n of chord) this.note(hz(n), t, 4.2, 'sawtooth', 0.05, 900, 0.5); // pad
    if (s % 4 === 0) this.kick(t);
    if (s % 8 === 4) this.hit(t, 0.16, 1800, 0.3);   // snare
    if (s % 2 === 0) this.hit(t, 0.035, 8000, 0.1);  // hat
  },

  note(freq, t, dur, type, vol, cutoff, attack = 0.005) {
    const o = this.ctx.createOscillator(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.setTargetAtTime(0, t + dur * 0.6, dur * 0.18);
    o.connect(f); f.connect(g); g.connect(this.musicGain);
    o.start(t);
    o.stop(t + dur * 1.6);
  },

  kick(t) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(0.75, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(g); g.connect(this.musicGain);
    o.start(t);
    o.stop(t + 0.24);
  },

  hit(t, dur, freq, vol) {
    const n = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    n.buffer = this.noiseBuffer();
    f.type = 'highpass';
    f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    n.connect(f); f.connect(g); g.connect(this.musicGain);
    n.start(t, Math.random());
    n.stop(t + dur);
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

  tick() {
    this.blip(440, 0.14, 'square', 0.2);
  },

  crash() {
    this.noise(0.6, 0.5, 800);
    this.blip(120, 0.5, 'sawtooth', 0.4, 40);
    this.blip(80, 0.7, 'square', 0.3, 30);
  },

  // force: 0.5 (light touch) to 2 (heavy hit)
  bump(force = 1) {
    // short metal scrape + thud
    this.noise(0.2 + force * 0.12, Math.min(0.5, 0.25 * force), 3200 - force * 1000);
    this.blip(170 - force * 35, 0.16 + force * 0.1, 'sawtooth', Math.min(0.4, 0.2 * force), 45);
  },

  repair() {
    [440, 554, 659, 880].forEach((f, i) => {
      setTimeout(() => this.blip(f, 0.14, 'triangle', 0.28), i * 60);
    });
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