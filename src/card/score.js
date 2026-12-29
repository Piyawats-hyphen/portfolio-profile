/*
  The opening's music, and the clock the opening runs on.

  Track: "The Awakening" by Patrick Patrikios, from the YouTube Audio Library (licence: no attribution
  required). The licence allows the track inside your own content but not as a file on its own, so the
  site never links to the file or offers it as a download: it only plays inside the opening.

  audio/score.mp3 is a cut of the track, made with ffmpeg: 0:00 to 0:57.87, then 1:20.24 to the end,
  joined with a 40 ms crossfade inside a quiet dip. The two sides are exactly 8 bars apart (85.69 BPM),
  so the beat carries on across the join. 70.76 s, 160 kbps.

  The opening is timed to the music, so the music is the clock: app.js sets the animation time from
  time() on every frame, and dropped frames cannot make the picture drift from the sound.
*/
import url from "./audio/score.mp3";

// Times in the cut, in seconds, read from the waveform. They are not taken from the beat grid,
// because the big entrances land about 0.1 s before the grid beat.
export const CUE = {
  first: 0.733,  // the first sound: a low tone that falls about two octaves until 6.1 s while it swells
  preHit: 6.09,  // a small hit just before the impact
  impact: 6.19,  // the first impact
  hit2: 11.91,   // a low hit at the end of a 2 s riser
  hit3: 17.52    // the heaviest low hit, at the end of a riser that starts at 15.3 s
};
// the beat grid: 85.69 BPM, 4 beats to the bar, bar 1 starts at 0.718 s
export const BEAT = 60 / 85.69, BAR = 4 * BEAT, BAR1 = 0.718;
// the start of bar n, beat b (both counted from 1)
export const onBeat = (n, b = 1) => BAR1 + (n - 1) * BAR + (b - 1) * BEAT;

// Where ffmpeg finds the first sample above 0.003 in either channel. Some decoders keep the encoder
// delay at the start of the file; they find the first sound later, and the difference is skipped.
const FIRST_SOUND = 0.7332;
const LEVEL = 0.85;

export class Score {
  constructor() {
    this.buffer = null;
    this.ctx = null;
    this.src = null;
    this.gain = null;
    this.offset = 0;   // seconds the decoded file runs late (encoder delay that was not removed)
    this.t0 = 0;       // context time at which the music is at 0
    this.playing = false;
    this.suspended = false;
    this.loaded = this.load();
  }

  async load() {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.arrayBuffer();
      // decode before the visitor clicks: an offline context needs no click and makes no sound
      const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      this.buffer = await new OAC(2, 44100, 44100).decodeAudioData(data);
      const late = firstSound(this.buffer) - FIRST_SOUND;
      this.offset = late > -0.1 && late < 0.25 ? late : 0;
      return true;
    } catch (err) {
      console.warn("The music could not be loaded; the opening runs without it.", err);
      return false;
    }
  }

  // start from the beginning, through `out` (the sound master, so "Sound off" mutes it)
  play(ctx, out) {
    this.stop(0);
    this.ctx = ctx;
    this.gain = ctx.createGain();
    this.gain.gain.value = LEVEL;
    this.gain.connect(out);
    const src = ctx.createBufferSource();
    src.buffer = this.buffer;
    src.connect(this.gain);
    const at = ctx.currentTime + 0.06;   // a little ahead, so the first samples are not cut off
    const from = Math.max(0, this.offset);
    src.start(at, from);
    // buffer time b is music time b - offset, and buffer time `from` plays at `at`
    this.t0 = at - from + this.offset;
    src.onended = () => { if (this.src === src) this.playing = false; };
    this.src = src;
    this.playing = true;
  }

  // the music time the visitor is hearing now, in seconds (null when no music is playing)
  time() {
    if (!this.playing) return null;
    const c = this.ctx;
    let heard = c.currentTime - (c.outputLatency || c.baseLatency || 0);
    if (c.getOutputTimestamp && c.state === "running") {
      const ts = c.getOutputTimestamp();
      const since = (performance.now() - ts.performanceTime) / 1000;
      if (ts.contextTime > 0 && since >= 0 && since < 0.2) heard = ts.contextTime + since;
    }
    return Math.max(0, heard - this.t0);
  }

  // fade out over `seconds`, then stop
  stop(seconds = 0.05) {
    if (!this.src) return;
    const now = this.ctx.currentTime;
    this.gain.gain.cancelScheduledValues(now);
    this.gain.gain.setValueAtTime(this.gain.gain.value, now);
    this.gain.gain.linearRampToValueAtTime(0, now + Math.max(0.01, seconds));
    this.src.stop(now + Math.max(0.01, seconds) + 0.02);
    this.src = null;
    this.playing = false;
  }

  // freeze the music and its clock (the page is hidden, or the paper world is put away)
  suspend() {
    if (!this.ctx || this.ctx.state !== "running") return;
    this.suspended = true;
    this.ctx.suspend();
  }
  resume() {
    if (!this.ctx || !this.suspended) return;
    this.suspended = false;
    this.ctx.resume();
  }
}

function firstSound(buffer) {
  const channels = [];
  for (let c = 0; c < buffer.numberOfChannels; c++) channels.push(buffer.getChannelData(c));
  const n = Math.min(buffer.length, Math.round(buffer.sampleRate * 3));
  for (let i = 0; i < n; i++) {
    for (const d of channels) if (Math.abs(d[i]) > 0.003) return i / buffer.sampleRate;
  }
  return FIRST_SOUND;
}
