// audio.js — every sound is synthesised live: a slow evening pad, wind,
// footsteps, cart rumble and the lantern-delivery chime arpeggio.
export class ValeAudio {
  constructor() { this.ctx = null; this.muted = false; }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);
    this.padChord();
    this.windLoop();
  }
  tone(freq, t0, dur, type, gain, slideTo) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }
  padChord() {
    if (!this.ctx) return;
    const chords = [[220, 277.2, 329.6], [174.6, 220, 261.6], [196, 246.9, 293.7], [164.8, 220, 329.6]];
    let step = 0;
    const play = () => {
      if (!this.ctx) return;
      const t = this.ctx.currentTime + 0.1;
      for (const f of chords[step % chords.length]) {
        this.tone(f, t, 7.5, 'triangle', 0.045);
        this.tone(f * 2, t + 1.2, 5.5, 'sine', 0.018);
      }
      step++;
      this.padTimer = setTimeout(play, 6800);
    };
    play();
  }
  windLoop() {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; data[i] = last * 3.2; }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0.05;
    src.connect(filter); filter.connect(this.windGain); this.windGain.connect(this.master);
    src.start();
  }
  setWind(amount) {
    if (this.windGain) this.windGain.gain.value = 0.04 + Math.min(amount, 1) * 0.1;
  }
  step(inWater) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(inWater ? 320 : 140, t, 0.12, 'sine', 0.05, inWater ? 180 : 90);
  }
  jump() { if (this.ctx) this.tone(330, this.ctx.currentTime, 0.22, 'sine', 0.07, 560); }
  mount() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(196, t, 0.18, 'triangle', 0.1);
    this.tone(294, t + 0.12, 0.24, 'triangle', 0.1);
  }
  deliver(finale) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const notes = finale ? [523.3, 659.3, 784, 1046.5, 1318.5] : [659.3, 880, 1046.5];
    notes.forEach((f, i) => {
      this.tone(f, t + i * 0.14, 1.1, 'sine', 0.14);
      this.tone(f * 2, t + i * 0.14, 0.7, 'triangle', 0.05);
    });
  }
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
