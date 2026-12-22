// All sound is synthesised with WebAudio: engine hum that tracks speed,
// pickup blips, boost whoosh, lap chime and a finish fanfare. M mutes.

let ctx = null;
let master = null;
let engineOsc = null;
let engineGain = null;
let muted = false;

function ensureContext() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    return false;
  }
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  // Engine: two detuned saws through a low-pass, pitch follows speed.
  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 55;
  const sub = ctx.createOscillator();
  sub.type = 'square';
  sub.frequency.value = 28;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 620;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engineOsc.connect(filter);
  sub.connect(filter);
  filter.connect(engineGain);
  engineGain.connect(master);
  engineOsc.start();
  sub.start();
  engineOsc._sub = sub;
  engineOsc._filter = filter;
  return true;
}

function tone(freq, dur, type = 'sine', vol = 0.22, when = 0, slideTo = null) {
  if (!ensureContext()) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noiseBurst(dur, vol, freqFrom, freqTo) {
  if (!ensureContext()) return;
  const t = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(freqFrom, t);
  filter.frequency.exponentialRampToValueAtTime(freqTo, t + dur);
  const gain = ctx.createGain();
  gain.gain.value = vol;
  src.connect(filter); filter.connect(gain); gain.connect(master);
  src.start(t);
}

export const audio = {
  unlock() { ensureContext(); },
  toggleMute() {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : 0.5;
    return muted;
  },
  get muted() { return muted; },
  /** Engine pitch/volume from the player kart's speed each frame. */
  engine(speedRatio, racing) {
    if (!ctx || !engineOsc) return;
    const t = ctx.currentTime;
    const freq = 52 + speedRatio * 165;
    engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
    engineOsc._sub.frequency.setTargetAtTime(freq / 2, t, 0.06);
    engineOsc._filter.frequency.setTargetAtTime(480 + speedRatio * 1500, t, 0.08);
    engineGain.gain.setTargetAtTime(racing ? 0.045 + speedRatio * 0.07 : 0, t, 0.09);
  },
  countBeep(final) { tone(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.16); },
  pickup() { tone(660, 0.12, 'sine', 0.2); tone(990, 0.18, 'sine', 0.2, 0.09); },
  itemReady() { tone(784, 0.12, 'triangle', 0.22); tone(1175, 0.22, 'triangle', 0.22, 0.1); },
  boost() { noiseBurst(0.55, 0.3, 400, 2600); tone(220, 0.5, 'sawtooth', 0.1, 0, 660); },
  shield() { tone(520, 0.35, 'sine', 0.18, 0, 1040); },
  slick() { tone(300, 0.25, 'sine', 0.16, 0, 140); },
  rocket() { noiseBurst(0.7, 0.26, 900, 3200); },
  spin() { tone(700, 0.55, 'square', 0.13, 0, 160); },
  bump() { noiseBurst(0.12, 0.16, 220, 90); },
  lap(finalLap) {
    tone(659, 0.16, 'triangle', 0.24);
    tone(880, 0.16, 'triangle', 0.24, 0.14);
    if (finalLap) tone(1319, 0.4, 'triangle', 0.26, 0.28);
  },
  fanfare() {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.34, 'triangle', 0.24, i * 0.17));
    noiseBurst(0.9, 0.08, 3000, 6000);
  },
  click() { tone(740, 0.07, 'sine', 0.16); },
};
