// Christmas background music: Jingle Bells (public domain) on a loop, played by
// a small Web Audio synth: a music-box melody, a soft bass and sleigh bells,
// through a little reverb. No audio file to download.
//
// Melodies are written as "NOTE:beats" tokens (default 1 beat, "r" = rest),
// with "|" between bars. `bass` gives one root note per bar, after the pickup.

const SEMITONE = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, Bb: 10, B: 11 };

export function frequency(name) {
  const [, pitch, octave] = /^([A-G](?:#|b)?)(\d)$/.exec(name);
  const midi = (Number(octave) + 1) * 12 + SEMITONE[pitch];
  return 440 * 2 ** ((midi - 69) / 12);
}

export function parseBars(src) {
  return src.split('|').map((bar) => bar.trim().split(/\s+/).filter(Boolean).map((token) => {
    const [note, beats] = token.split(':');
    return { note: note === 'r' ? null : note, beats: beats ? Number(beats) : 1 };
  }));
}

const JINGLE_VERSE = `
  G3 E4 D4 C4 | G3:3 G3:0.5 G3:0.5 | G3 E4 D4 C4 | A3:4 |
  A3 F4 E4 D4 | B3:4 | G4 G4 F4 D4 | E4:4 |
  G3 E4 D4 C4 | G3:4 | G3 E4 D4 C4 | A3:3 A3 |
  A3 F4 E4 D4 | G4 G4 G4 G4 | A4 G4 F4 D4 | C4:4`;
const JINGLE_CHORUS = `
  E4 E4 E4:2 | E4 E4 E4:2 | E4 G4 C4:1.5 D4:0.5 | E4:4 |
  F4 F4 F4:1.5 F4:0.5 | F4 E4 E4 E4:0.5 E4:0.5 | E4 D4 D4 E4 | D4:2 G4:2 |
  E4 E4 E4:2 | E4 E4 E4:2 | E4 G4 C4:1.5 D4:0.5 | E4:4 |
  F4 F4 F4:1.5 F4:0.5 | F4 E4 E4 E4:0.5 E4:0.5 | G4 G4 F4 D4 | C4:4`;

export const CAROLS = [
  {
    title: 'Jingle Bells',
    bpm: 168,
    beatsPerBar: 4,
    bells: true,
    melody: `${JINGLE_VERSE} | ${JINGLE_CHORUS}`,
    bass: 'C3 C3 C3 F2 F2 G2 G2 C3 C3 C3 C3 F2 F2 G2 G2 C3  C3 C3 C3 C3 F2 C3 D3 G2 C3 C3 C3 C3 F2 C3 G2 C3',
  },
];

// Every note and bass hit of a carol, in beats from its start.
export function arrange(carol) {
  const events = [];
  let beat = 0;
  if (carol.pickup) {
    for (const n of parseBars(carol.pickup)[0]) {
      if (n.note) events.push({ beat, kind: 'melody', note: n.note, beats: n.beats });
      beat += n.beats;
    }
  }
  const start = beat;
  for (const bar of parseBars(carol.melody)) {
    for (const n of bar) {
      if (n.note) events.push({ beat, kind: 'melody', note: n.note, beats: n.beats });
      beat += n.beats;
    }
  }
  carol.bass.trim().split(/\s+/).forEach((note, i) => {
    const barStart = start + i * carol.beatsPerBar;
    events.push({ beat: barStart, kind: 'bass', note, beats: carol.beatsPerBar });
    if (carol.beatsPerBar === 4) events.push({ beat: barStart + 2, kind: 'bass', note, beats: 2, soft: true });
  });
  if (carol.bells) {
    for (let b = start; b < beat; b += 0.5) events.push({ beat: b, kind: 'bell', accent: b % 1 === 0 });
  }
  return { events: events.sort((a, b) => a.beat - b.beat), length: beat };
}

const LOOKAHEAD = 0.25; // seconds of notes scheduled ahead of the clock
const HIDDEN_LOOKAHEAD = 2; // the same while the browser tab is in the background
const GAP_BEATS = 0; // the last bar is a held note, so the loop runs straight on

export class CarolPlayer {
  constructor({ onTrack } = {}) {
    this.onTrack = onTrack;
    this.index = 0;
    this.volume = 0.6;
    this.timer = null;
  }

  setup() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 6;
    this.master.connect(limiter).connect(ctx.destination);

    // A short, soft room so the music box doesn't sound dry.
    const reverb = ctx.createConvolver();
    const seconds = 2.4;
    const impulse = ctx.createBuffer(2, ctx.sampleRate * seconds, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch += 1) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
    }
    reverb.buffer = impulse;
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.3;
    this.reverbSend.connect(reverb).connect(this.master);

    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const noise = this.noise.getChannelData(0);
    for (let i = 0; i < noise.length; i += 1) noise[i] = Math.random() * 2 - 1;

    this.load(this.index, ctx.currentTime + 0.15);
  }

  // Starts carol `index` at time `at`.
  load(index, at) {
    const { ctx } = this;
    this.index = (index + CAROLS.length) % CAROLS.length;
    this.carol = CAROLS[this.index];
    this.arrangement = arrange(this.carol);
    this.cursor = 0;
    this.startTime = at;
    // One bus for every pass of the loop, so nothing piles up on a long visit.
    if (!this.bus) {
      this.bus = ctx.createGain();
      this.bus.connect(this.master);
      this.bus.connect(this.reverbSend);
    }
    this.onTrack?.(this.index);
  }

  timeOf(beat) {
    return this.startTime + (beat * 60) / this.carol.bpm;
  }

  tick() {
    const { ctx } = this;
    // Browsers may run timers less often in a background tab, so schedule
    // further ahead there to keep the music going without gaps.
    const horizon = ctx.currentTime + (document.hidden ? HIDDEN_LOOKAHEAD : LOOKAHEAD);
    const { events, length } = this.arrangement;
    // If the timer was held up, skip notes whose time has passed instead of
    // playing them all at once, and carry on in time.
    while (this.cursor < events.length && this.timeOf(events[this.cursor].beat) < ctx.currentTime - 0.05) {
      this.cursor += 1;
    }
    while (this.cursor < events.length && this.timeOf(events[this.cursor].beat) < horizon) {
      this.play(events[this.cursor], this.timeOf(events[this.cursor].beat));
      this.cursor += 1;
    }
    if (this.cursor >= events.length && this.timeOf(length + GAP_BEATS) < horizon) {
      this.load(this.index, this.timeOf(length + GAP_BEATS)); // loop
    }
  }

  play(event, t) {
    const seconds = (event.beats * 60) / this.carol.bpm;
    if (event.kind === 'melody') this.musicBox(frequency(event.note), t, seconds);
    else if (event.kind === 'bass') this.bassNote(frequency(event.note), t, seconds, event.soft);
    else this.sleighBell(t, event.accent);
  }

  musicBox(f, t, seconds) {
    const { ctx } = this;
    const ring = Math.min(2.6, 1.2 + seconds * 0.6);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.22, t + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, t + ring);
    env.connect(this.bus);

    const partials = [[1, 1], [2, 0.18], [4.2, 0.05]];
    for (const [ratio, level] of partials) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f * ratio;
      const g = ctx.createGain();
      g.gain.value = level;
      // The high "ting" dies away much faster than the body of the note.
      if (ratio > 2) g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      osc.connect(g).connect(env);
      osc.start(t);
      osc.stop(t + ring + 0.05);
    }
  }

  bassNote(f, t, seconds, soft) {
    const { ctx } = this;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = f;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 700;
    const env = ctx.createGain();
    const peak = soft ? 0.07 : 0.11;
    const end = t + Math.max(0.6, seconds * 0.9);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(peak, t + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(filter).connect(env).connect(this.bus);
    osc.start(t);
    osc.stop(end + 0.05);
  }

  sleighBell(t, accent) {
    const { ctx } = this;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 7000;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(accent ? 0.05 : 0.025, t + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    src.connect(filter).connect(env).connect(this.bus);
    src.start(t, Math.random() * 0.8, 0.16);
  }

  async start() {
    if (!this.ctx) this.setup();
    await this.ctx.resume();
    if (!this.timer) this.timer = setInterval(() => this.tick(), 25);
    this.tick();
  }

  pause() {
    clearInterval(this.timer);
    this.timer = null;
    return this.ctx?.suspend();
  }

  setVolume(level) {
    this.volume = level;
    if (this.master) this.master.gain.setTargetAtTime(level, this.ctx.currentTime, 0.05);
  }

  close() {
    clearInterval(this.timer);
    this.timer = null;
    this.ctx?.close();
    this.ctx = null;
  }
}
