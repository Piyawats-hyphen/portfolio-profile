/*
  Sound, made live with Web Audio. No recordings, so nothing to license or download.
    click    the desk lamp switch
    slide    paper pushed across wood
    crease   a fold pressed flat
    rustle   paper moving during a fold
    flutter  paper birds taking off
    music    a warm pad; a second layer (soft plucks) joins when the world stands up
  Starts muted. Nothing plays until the visitor turns sound on.
*/
export class Sound {
  constructor() { this.ctx = null; this.on = false; this.layers = 0; }

  enable() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 2;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.startPad();
    }
    this.ctx.resume();
    this.on = true;
    this.master.gain.setTargetAtTime(0.7, this.ctx.currentTime, 0.3);
    return true;
  }

  disable() {
    if (!this.ctx) return;
    this.on = false;
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
  }

  burst({ dur = 0.2, freq = 2000, q = 1, type = "bandpass", gain = 0.5, attack = 0.002, sweepTo = null, when = 0 }) {
    if (!this.on) return;
    const c = this.ctx, t = c.currentTime + when;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = c.createBiquadFilter();
    f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t, Math.random()); src.stop(t + dur + 0.05);
  }

  tone(freq, dur, gain, when = 0, type = "sine") {
    if (!this.on) return;
    const c = this.ctx, t = c.currentTime + when;
    const o = c.createOscillator();
    o.type = type; o.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  click() { this.burst({ dur: 0.05, freq: 3200, q: 4, gain: 0.5 }); this.tone(140, 0.08, 0.25); }
  slide() { this.burst({ dur: 0.7, freq: 900, q: 0.6, gain: 0.18, attack: 0.15, sweepTo: 2400 }); }
  crease() {
    this.burst({ dur: 0.09, freq: 4200, q: 1.5, type: "highpass", gain: 0.55 });
    this.burst({ dur: 0.16, freq: 700, q: 0.9, gain: 0.3, when: 0.005 });
  }
  rustle(dur = 0.9) {
    for (let i = 0; i < 5; i++) this.burst({ dur: 0.12 + Math.random() * 0.2, freq: 1800 + Math.random() * 3000, q: 0.8, gain: 0.08 + Math.random() * 0.08, when: (i / 5) * dur });
  }
  flutter() {
    for (let i = 0; i < 10; i++) this.burst({ dur: 0.05, freq: 2600 + Math.random() * 1500, q: 2, gain: 0.07, when: i * 0.06 + Math.random() * 0.03 });
  }

  startPad() {
    const c = this.ctx;
    this.padGain = c.createGain();
    this.padGain.gain.value = 0.0;
    const lp = c.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = 900; lp.Q.value = 0.4;
    this.padGain.connect(lp); lp.connect(this.master);
    // D major 9, low and soft
    [146.83, 220.0, 329.63, 369.99].forEach((f, i) => {
      [-4, 4].forEach((det) => {
        const o = c.createOscillator();
        o.type = "triangle"; o.frequency.value = f; o.detune.value = det + i;
        const g = c.createGain(); g.gain.value = 0.05;
        o.connect(g); g.connect(this.padGain);
        o.start();
      });
    });
    const lfo = c.createOscillator(); lfo.frequency.value = 0.07;
    const lfoG = c.createGain(); lfoG.gain.value = 300;
    lfo.connect(lfoG); lfoG.connect(lp.frequency); lfo.start();
    this.padGain.gain.setTargetAtTime(0.5, c.currentTime, 2.5);
  }

  // second layer: soft plucks on a pentatonic scale, irregular like wind chimes
  addPlucks() {
    if (this.plucking) return;
    this.plucking = true;
    const notes = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66];
    const tick = () => {
      if (!this.plucking) return;
      if (this.on) {
        const f = notes[Math.floor(Math.random() * notes.length)];
        this.tone(f, 2.2, 0.05);
        this.tone(f * 2, 0.9, 0.012);
      }
      this.pluckTimer = setTimeout(tick, 700 + Math.random() * 1600);
    };
    tick();
  }
  stopPlucks() { this.plucking = false; clearTimeout(this.pluckTimer); }
}
