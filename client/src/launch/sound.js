// Sounds for the New Year launch, made in the browser (nothing to download).
// Browsers allow them only after a tap. Every deep sound has a brighter one on
// top, because phone speakers hardly play anything below 300 Hz.

const MAX_BOOMS = 7;

export class LaunchSound {
  constructor() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) throw new Error('No Web Audio');
    this.ctx = new Context();
    this.out = this.ctx.createGain();
    this.out.gain.value = 1;
    const limiter = this.ctx.createDynamicsCompressor();
    limiter.threshold.value = -16;
    limiter.ratio.value = 8;
    this.out.connect(limiter).connect(this.ctx.destination);
    this.booms = 0;
    // Two seconds of noise, shared by every sound that needs some.
    const length = this.ctx.sampleRate * 2;
    this.noise = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  }

  // Also after a call or another app has stopped it.
  resume() { return this.ctx.state === 'running' ? Promise.resolve() : this.ctx.resume(); }

  // iPhones: play even when the ring switch is on silent, like a video does.
  evenOnSilent() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* stays quiet on silent */ }
  }

  close() { this.ctx.close().catch(() => {}); }

  // A shaped piece: source -> [filter] -> volume that fades away.
  shape(source, { filter, volume, attack = 0.004, length, at = 0, pan = 0 }) {
    const t = this.ctx.currentTime + at;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    let node = source;
    if (filter) node = node.connect(filter);
    node.connect(gain);
    if (pan && this.ctx.createStereoPanner) {
      const side = this.ctx.createStereoPanner();
      side.pan.value = pan;
      gain.connect(side).connect(this.out);
    } else gain.connect(this.out);
    source.start(t, source.buffer ? Math.random() : undefined);
    source.stop(t + length + 0.05);
    return source;
  }

  filter(type, from, to, length, q = 0.8, at = 0) {
    const f = this.ctx.createBiquadFilter();
    const t = this.ctx.currentTime + at;
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + length);
    return f;
  }

  hiss() {
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    return source;
  }

  tone(type, from, to, length, at = 0) {
    const o = this.ctx.createOscillator();
    const t = this.ctx.currentTime + at;
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + length);
    return o;
  }

  key() { this.shape(this.hiss(), { filter: this.filter('bandpass', 2400, 0, 0, 1.4), volume: 0.12, length: 0.035 }); }

  // The last ten seconds: a heartbeat that climbs.
  pulse(left) {
    const lift = 1 + (10 - left) * 0.045;
    this.shape(this.tone('sine', 92 * lift, 46 * lift, 0.22), { volume: 0.75, length: 0.28 });
    this.shape(this.tone('triangle', 440 * lift, 330 * lift, 0.16), { volume: 0.3, length: 0.2 });
    this.shape(this.hiss(), { filter: this.filter('bandpass', 900 * lift, 0, 0, 2), volume: 0.12, length: 0.05 });
  }

  rise() {
    this.shape(this.hiss(), { filter: this.filter('bandpass', 500, 2600, 0.8, 5), volume: 0.12, attack: 0.25, length: 0.85 });
  }

  boom({ size = 1, x = 0.5, style = 'peony' } = {}) {
    if (this.booms >= MAX_BOOMS) return;
    this.booms += 1;
    setTimeout(() => { this.booms -= 1; }, 700);
    const pan = (x - 0.5) * 1.2;
    const at = 0.06 + Math.random() * 0.08; // light first, then sound
    this.shape(this.tone('sine', 88, 32, 0.5, at), { volume: Math.min(0.8, 0.5 * size), length: 0.7, at, pan });
    this.shape(this.hiss(), { filter: this.filter('lowpass', 1700, 130, 0.8, 0.6, at), volume: Math.min(0.6, 0.38 * size), length: 1.1, at, pan });
    this.shape(this.hiss(), { filter: this.filter('bandpass', 1500, 500, 0.3, 0.7, at), volume: Math.min(0.7, 0.5 * size), attack: 0.002, length: 0.4, at, pan });
    if (style === 'willow' || style === 'code') {
      for (let i = 0; i < 14; i += 1) {
        this.shape(this.hiss(), { filter: this.filter('highpass', 3200), volume: 0.02 + Math.random() * 0.05, attack: 0.001, length: 0.03, at: at + 0.5 + Math.random() * 1.3, pan });
      }
    }
  }

  // Midnight: one warm chord under the first burst.
  midnight() {
    [130.8, 196, 261.6, 329.6, 392, 523.3].forEach((hz, i) => {
      this.shape(this.tone('triangle', hz), { filter: this.filter('lowpass', 1800), volume: 0.11, attack: 0.05 + i * 0.05, length: 4.5 });
    });
    this.boom({ size: 1.6 });
  }
}
