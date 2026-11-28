/*
 * The holiday tune for the home screen: an original 16-bar waltz in F, played live with Web Audio
 * so there is nothing to download. A music box carries the tune over soft celesta chords, a plucked
 * bass, a warm pad and a light shake of sleigh bells, all through a small generated room reverb.
 * It loops until stopped.
 */

/** Notes as [eighth within the bar (0..5), MIDI note, length in eighths]. */
type Note = [number, number, number];

const MELODY: Note[][] = [
  [[0, 72, 2], [2, 77, 2], [4, 76, 1], [5, 74, 1]],
  [[0, 74, 4], [4, 69, 2]],
  [[0, 70, 2], [2, 74, 2], [4, 77, 2]],
  [[0, 76, 4], [4, 79, 2]],
  [[0, 81, 2], [2, 79, 1], [3, 77, 1], [4, 76, 2]],
  [[0, 76, 2], [2, 72, 2], [4, 69, 2]],
  [[0, 74, 2], [2, 72, 1], [3, 70, 1], [4, 69, 2]],
  [[0, 67, 6]],
  [[0, 69, 2], [2, 74, 2], [4, 77, 2]],
  [[0, 79, 4], [4, 77, 2]],
  [[0, 76, 2], [2, 77, 2], [4, 81, 2]],
  [[0, 79, 6]],
  [[0, 77, 2], [2, 74, 2], [4, 70, 2]],
  [[0, 72, 2], [2, 76, 2], [4, 79, 2]],
  [[0, 77, 1], [1, 76, 1], [2, 77, 4]],
  [[2, 84, 1], [3, 81, 1], [4, 77, 2]],
];

/** Each bar's chord: bass note and the three chord tones. */
const F: [number, number[]] = [41, [65, 69, 72]];
const Dm: [number, number[]] = [38, [62, 65, 69]];
const Bb: [number, number[]] = [46, [62, 65, 70]];
const C: [number, number[]] = [36, [64, 67, 72]];
const Am: [number, number[]] = [45, [64, 69, 72]];
const C7: [number, number[]] = [36, [64, 67, 70]];
const CHORDS = [F, Dm, Bb, C, F, Am, Bb, C7, Dm, Bb, F, C, Bb, C, F, F];

const BPM = 104;
const LEVEL = 3.6;
const BEAT = 60 / BPM;
const BAR = BEAT * 3;
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export function startWinterTune(ctx: AudioContext, dest: AudioNode): { stop: () => void } {
  const out = ctx.createGain();
  out.gain.value = 0;
  // Brought up to sit a little under the main music track at the same Music volume
  out.gain.setTargetAtTime(LEVEL, ctx.currentTime, 0.6);
  out.connect(dest);
  // A small room: decaying stereo noise as the impulse
  const verb = ctx.createConvolver();
  const len = Math.floor(ctx.sampleRate * 2.4);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  verb.buffer = ir;
  const wet = ctx.createGain();
  wet.gain.value = 0.32;
  verb.connect(wet).connect(out);
  const dry = ctx.createGain();
  dry.gain.value = 0.8;
  dry.connect(out);
  const send = (node: AudioNode) => {
    node.connect(dry);
    node.connect(verb);
  };
  // A short noise buffer for the sleigh bells
  const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.25), ctx.sampleRate);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  /** Music box: a sine with a bright, quickly fading bell partial on top. */
  const box = (m: number, at: number, dur: number, vol: number) => {
    const f = hz(m);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, at + Math.max(1.2, dur * 2.2));
    const carrier = ctx.createOscillator();
    carrier.frequency.value = f;
    const mod = ctx.createOscillator();
    mod.frequency.value = f * 3.5;
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(f * 1.6, at);
    depth.gain.exponentialRampToValueAtTime(f * 0.05, at + 0.35);
    mod.connect(depth).connect(carrier.frequency);
    carrier.connect(g);
    send(g);
    const end = at + Math.max(1.3, dur * 2.3);
    for (const o of [carrier, mod]) {
      o.start(at);
      o.stop(end);
    }
  };
  /** Plucked bass: a triangle that dies away quickly. */
  const bass = (m: number, at: number) => {
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = hz(m);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.34, at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.9);
    o.connect(g);
    send(g);
    o.start(at);
    o.stop(at + 1);
  };
  /** Warm pad under each bar: two detuned saws through a low filter, swelling in and out. */
  const pad = (notes: number[], at: number) => {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.035, at + BAR * 0.45);
    g.gain.linearRampToValueAtTime(0, at + BAR * 1.05);
    lp.connect(g);
    send(g);
    for (const m of notes)
      for (const det of [-7, 7]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = hz(m - 12);
        o.detune.value = det;
        o.connect(lp);
        o.start(at);
        o.stop(at + BAR * 1.1);
      }
  };
  /** Sleigh bells: a burst of high, ringing noise. */
  const bells = (at: number, vol: number) => {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 7500;
    hp.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.005);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.2);
    src.connect(hp).connect(g);
    send(g);
    src.start(at);
    src.stop(at + 0.25);
  };

  let bar = 0;
  let next = ctx.currentTime + 0.15;
  const schedule = () => {
    // Keep a second and a half of music queued, so a busy or background tab doesn't stutter
    while (next < ctx.currentTime + 1.5) {
      const i = bar % 16;
      const [root, chord] = CHORDS[i];
      for (const [slot, m, l] of MELODY[i]) box(m, next + (slot * BEAT) / 2, (l * BEAT) / 2, 0.2);
      bass(root, next);
      // Celesta chords on beats two and three, an octave down and quiet
      for (const b of [1, 2]) for (const m of chord) box(m - 12, next + b * BEAT, BEAT, 0.045);
      pad(chord, next);
      // The bells come in on the second time round
      if (bar >= 16) for (let e = 0; e < 6; e++) bells(next + (e * BEAT) / 2, e === 0 ? 0.11 : e % 2 ? 0.035 : 0.06);
      next += BAR;
      bar++;
    }
  };
  schedule();
  const timer = setInterval(schedule, 250);
  return {
    stop: () => {
      clearInterval(timer);
      out.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
      setTimeout(() => out.disconnect(), 2000);
    },
  };
}
