/**
 * Generates the phone's sound effects, synthesised here so they are the app's own. The chimes are a handful of short
 * notes from sine partials: each starts softly (no click), is short and stays quiet beside speech, since they sit
 * under the lesson audio, and a wrong answer is a low, muffled pair of falling notes, never a buzzer. The
 * typewriter's keys, heard while writing in its face, are struck instead: shaped noise and resonances (see below).
 *
 * Run from the repo root after changing a sound (it needs ffmpeg on the path):
 *
 *   node mobile/scripts/generate-sounds.mjs
 *   node mobile/scripts/generate-sounds.mjs potion     (only the sounds named)
 *
 * Writes mono AAC files (.m4a) to mobile/assets/sounds/, which both phones play natively at a fifth of a WAV's size.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RATE = 44_100;
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'sounds');

/** A note's frequency, from its distance in semitones from A4. */
const hz = (semitonesFromA4) => 440 * 2 ** (semitonesFromA4 / 12);
const NOTE = { A3: -12, C4: -9, E4: -5, F4: -4, G4: -2, A4: 0, B4: 2, C5: 3, D5: 5, E5: 7, Fs5: 9, G5: 10, Gs5: 11, A5: 12, B5: 14, C6: 15, Cs6: 16, D6: 17, Ds6: 18, E6: 19, Fs6: 21, G6: 22, A6: 24, B6: 26, D7: 29 };

/**
 * One struck note: a soft bell's partials (the fundamental, its octave and a quieter twelfth), a 6 ms rise to
 * avoid a click (`attack`, shorter for a bell meant to ping), and an exponential decay of `decay` seconds.
 */
function bell(buffer, start, freq, { gain = 0.5, decay = 0.35, length = 0.6, attack = 0.006, partials = [[1, 1], [2, 0.32], [3, 0.12]] } = {}) {
  const from = Math.round(start * RATE);
  const n = Math.round(length * RATE);
  for (let i = 0; i < n && from + i < buffer.length; i++) {
    const t = i / RATE;
    const rise = Math.min(1, t / attack);
    const envelope = rise * Math.exp(-t / decay);
    let sample = 0;
    for (const [ratio, amp] of partials) sample += amp * Math.sin(2 * Math.PI * freq * ratio * t);
    buffer[from + i] += gain * envelope * sample;
  }
}

/** A short, soft room: a few faint echoes, so a chime rings rather than stops dead. */
function room(buffer, taps = [[0.043, 0.18], [0.071, 0.12], [0.113, 0.08]]) {
  const out = Float64Array.from(buffer);
  for (const [delay, amp] of taps) {
    const d = Math.round(delay * RATE);
    for (let i = d; i < out.length; i++) out[i] += amp * buffer[i - d];
  }
  return out;
}

/** Scaled so its loudest moment is `peak` of full scale, then faded out over the last 30 ms. */
function finish(buffer, peak) {
  let max = 0;
  for (const v of buffer) max = Math.max(max, Math.abs(v));
  const scale = max > 0 ? peak / max : 0;
  const fade = Math.round(0.03 * RATE);
  return buffer.map((v, i) => v * scale * Math.min(1, (buffer.length - i) / fade));
}

function wav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((v, i) => data.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32767))), i * 2));
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

function make(seconds, draw, peak) {
  const buffer = new Float64Array(Math.round(seconds * RATE));
  draw(buffer);
  return wav(finish(room(buffer), peak));
}

/*
 * A right answer: two notes a fifth apart, the second a beat later. A run of right answers climbs a step each
 * time, up to the fourth, so the run can be heard.
 */
const CORRECT = [
  [NOTE.E5, NOTE.B5],
  [NOTE.Fs5, NOTE.Cs6],
  [NOTE.Gs5, NOTE.Ds6],
  [NOTE.B5, NOTE.Fs6],
];

const SOUNDS = {
  ...Object.fromEntries(
    CORRECT.map(([a, b], i) => [
      `correct-${i + 1}`,
      make(0.7, (buf) => {
        bell(buf, 0, hz(a), { gain: 0.5, decay: 0.16 });
        bell(buf, 0.085, hz(b), { gain: 0.6, decay: 0.3 });
      }, 0.5),
    ]),
  ),
  // A miss: low and muffled (almost no upper partials), falling a little, and quieter than a right answer.
  wrong: make(0.55, (buf) => {
    const soft = [[1, 1], [2, 0.08]];
    bell(buf, 0, hz(NOTE.A3), { gain: 0.6, decay: 0.12, partials: soft });
    bell(buf, 0.11, hz(NOTE.F4 - 12), { gain: 0.6, decay: 0.16, partials: soft });
  }, 0.32),
  // A lesson finished: four notes rising to the octave, the last left to ring.
  complete: make(1.6, (buf) => {
    [NOTE.C5, NOTE.E5, NOTE.G5].forEach((n, i) => bell(buf, i * 0.09, hz(n), { gain: 0.45, decay: 0.2 }));
    bell(buf, 0.27, hz(NOTE.C6), { gain: 0.6, decay: 0.55, length: 1.3 });
    bell(buf, 0.27, hz(NOTE.G6), { gain: 0.16, decay: 0.45, length: 1.1 });
  }, 0.55),
  // Something earned (a goal met, a streak kept, a badge, a gift): three quick high notes and a shimmer.
  reward: make(1.2, (buf) => {
    [NOTE.G6, NOTE.B6, NOTE.D7].forEach((n, i) => bell(buf, i * 0.06, hz(n), { gain: 0.35, decay: 0.25, partials: [[1, 1], [2.01, 0.25]] }));
    bell(buf, 0.18, hz(NOTE.G6) / 2, { gain: 0.3, decay: 0.5, length: 1 });
  }, 0.45),
  // A potion drunk and the hearts filled: three bell notes rising on E major, then a faint shimmer an octave over the last.
  potion: make(1.3, (buf) => {
    [NOTE.E5, NOTE.Gs5, NOTE.B5].forEach((n, i) => bell(buf, i * 0.11, hz(n), { gain: 0.45, decay: 0.35, length: 0.9, partials: [[1, 1], [2, 0.25]] }));
    bell(buf, 0.33, hz(NOTE.B5) * 2, { gain: 0.1, decay: 0.25, length: 0.8, partials: [[1, 1]] });
  }, 0.45),
};

// ── The typewriter's keys

/*
 * Struck rather than rung, as a real key's sound is made: a burst of noise shaped by filters and by a few resonances
 * (the type bar's metal, the platen's hard rubber, the frame's wood), set in a small room. That is what makes them
 * read as a machine on a desk rather than as beeps. The noise is seeded, so the same sound always makes the same file.
 */

/** A seeded source of noise between −1 and 1. */
function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
}

/** A burst of noise `seconds` long that rises in `attack` and dies away with time constant `decay`. */
function noise(random, seconds, { attack = 0.00005, decay = 0.0003 } = {}) {
  const out = new Float64Array(Math.round(seconds * RATE));
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    const envelope = Math.min(1, t / attack) * Math.exp(-t / decay);
    out[i] = envelope < 1e-6 ? 0 : random() * envelope;
  }
  return out;
}

/** A two-pole `low`, `high` or `band` pass filter at `freq`, with quality `q` (a band pass peaks at full height). */
function filter(signal, type, freq, q = Math.SQRT1_2) {
  const w = (2 * Math.PI * freq) / RATE;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  const passes = { low: [(1 - cos) / 2, 1 - cos, (1 - cos) / 2], high: [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2], band: [alpha, 0, -alpha] };
  const [b0, b1, b2] = passes[type];
  const [a0, a1, a2] = [1 + alpha, -2 * cos, 1 - alpha];
  const out = new Float64Array(signal.length);
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  for (let i = 0; i < signal.length; i++) {
    const x = signal[i];
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    [x2, x1, y2, y1] = [x1, x, y1, y];
    out[i] = y;
  }
  return out;
}

/** The resonances `signal` strikes, each [frequency, decay, gain] and all tuned by `tune`; a lone tap rings at its gain. */
function modes(signal, list, tune = 1) {
  const out = new Float64Array(signal.length);
  for (const [freq, decay, gain] of list) {
    const w = (2 * Math.PI * freq * tune) / RATE;
    const r = Math.exp(-1 / (decay * RATE));
    const [drive, back1, back2] = [Math.sin(w), 2 * r * Math.cos(w), r * r];
    let [y1, y2] = [0, 0];
    for (let i = 0; i < signal.length; i++) {
      const y = drive * signal[i] + back1 * y1 - back2 * y2;
      [y2, y1] = [y1, y];
      out[i] += gain * y;
    }
  }
  return out;
}

/** `signal` scaled so its loudest moment is 1, so the parts of a sound are balanced by their gains alone. */
function peaked(signal) {
  let max = 0;
  for (const v of signal) max = Math.max(max, Math.abs(v));
  return max > 0 ? signal.map((v) => v / max) : signal;
}

/** Adds `signal` into `buffer` from `at` seconds, at `gain`. */
function add(buffer, signal, at, gain) {
  const from = Math.round(at * RATE);
  for (let i = 0; i < signal.length && from + i < buffer.length; i++) buffer[from + i] += gain * signal[i];
}

/** The room around a desk: 50 ms of soft reflections, darkening as they fade, so a key is heard somewhere. */
function desk(buffer, random) {
  const echo = new Float64Array(Math.round(0.05 * RATE));
  for (let i = Math.round(0.0015 * RATE); i < echo.length; i++) echo[i] = random() * Math.exp(-i / RATE / 0.012);
  const reflections = filter(echo, 'low', 4500);
  let energy = 0;
  for (const v of reflections) energy += v * v;
  const wet = 0.18 / Math.sqrt(energy);
  const out = Float64Array.from(buffer);
  for (let i = 0; i < buffer.length; i++) {
    if (buffer[i] === 0) continue;
    for (let j = 0; j < reflections.length && i + j < out.length; j++) out[i + j] += wet * buffer[i] * reflections[j];
  }
  return out;
}

/** A typewriter's sound: drawn with seeded noise, freed of rumble no phone speaker plays, set in the room, scaled to `peak`. */
function typed(seconds, seed, draw, peak) {
  const random = seeded(seed);
  const buffer = new Float64Array(Math.round(seconds * RATE));
  draw(buffer, random);
  return wav(finish(desk(filter(buffer, 'high', 90), random), peak));
}

/** A small metal tick (the escapement letting the carriage step, a pawl, a ratchet's tooth): a snap, a brief ring, a little body. */
function tick(random, seconds, { snap, ring, body, tune = 1 }) {
  const hit = noise(random, seconds);
  const out = new Float64Array(hit.length);
  add(out, peaked(filter(hit, 'band', snap * tune, 1.2)), 0, 0.7);
  add(out, peaked(modes(hit, [[ring, 0.004, 1], [ring * 1.55, 0.003, 0.6]], tune)), 0, 0.8);
  add(out, peaked(modes(hit, [[body, 0.007, 1]], tune)), 0, 0.3);
  return peaked(out);
}

/** A knock of wood: a soft, low burst ringing the frame's resonances (`list`, as for `modes`). */
function knock(random, seconds, list, { decay = 0.0012, tone = 1500, tune = 1 } = {}) {
  return peaked(modes(filter(noise(random, seconds, { attack: 0.0003, decay }), 'low', tone), list, tune));
}

/**
 * A key: the type bar's crisp clack on the platen (its snap, the bar's metal ringing, the platen's rubber, and one
 * small bounce) over a short woody thump from the frame, then the escapement's tick as the carriage steps on.
 */
function strike(buffer, random, { tune, snap, bright, body, escape }) {
  const seconds = buffer.length / RATE;
  const hit = noise(random, seconds, { decay: 0.0004 });
  const clack = new Float64Array(hit.length);
  add(clack, peaked(filter(hit, 'band', snap, 0.8)), 0, 1);
  add(clack, peaked(filter(hit, 'high', 6500)), 0, 0.25);
  add(clack, peaked(modes(hit, [[2380, 0.008, 1], [3560, 0.006, 0.7], [4910, 0.004, 0.4], [6470, 0.003, 0.2]], tune)), 0, 0.55);
  add(clack, peaked(modes(hit, [[1240, 0.006, 1], [1730, 0.005, 0.8]], tune)), 0, 0.5);
  add(buffer, peaked(clack), 0.001, bright);
  add(buffer, peaked(filter(noise(random, seconds), 'band', snap * 0.85, 0.9)), 0.0028, 0.28 * bright);
  const frame = [[176, 0.018, 0.6], [372, 0.013, 0.8], [618, 0.01, 1], [1035, 0.007, 0.7], [1490, 0.005, 0.4]];
  add(buffer, knock(random, seconds, frame, { tone: 1600, tune }), 0.0015, 0.5 * body);
  add(buffer, tick(random, seconds - escape, { snap: 4600, ring: 2870, body: 1260, tune }), escape, 0.16);
}

/** Four strikes for the letters, each a little different in pitch, snap, brightness, body and when the escapement trips. */
const STRIKES = [
  { tune: 1, snap: 3400, bright: 1, body: 1, escape: 0.034 },
  { tune: 0.94, snap: 2950, bright: 0.9, body: 1.15, escape: 0.038 },
  { tune: 1.06, snap: 3900, bright: 1.08, body: 0.9, escape: 0.031 },
  { tune: 0.98, snap: 3200, bright: 0.96, body: 1.05, escape: 0.041 },
];

const TYPEWRITER = {
  ...Object.fromEntries(STRIKES.map((key, i) => [`typewriter-key-${i + 1}`, typed(0.14, 101 + i * 17, (buffer, random) => strike(buffer, random, key), 0.45)])),
  // The space bar strikes no letter: a deeper, duller thunk as the wide bar bottoms out, one end a moment after the other.
  'typewriter-space': typed(0.16, 211, (buffer, random) => {
    const bar = [[128, 0.03, 0.5], [262, 0.022, 0.8], [436, 0.016, 1], [705, 0.011, 0.7], [1120, 0.007, 0.4]];
    add(buffer, knock(random, 0.16, bar, { decay: 0.002, tone: 1000 }), 0.001, 1);
    add(buffer, knock(random, 0.15, [[272, 0.02, 0.8], [452, 0.014, 1], [731, 0.01, 0.6]], { decay: 0.0016, tone: 1100 }), 0.009, 0.3);
    const hit = noise(random, 0.16, { attack: 0.0001, decay: 0.0005 });
    const dull = new Float64Array(hit.length);
    add(dull, peaked(filter(hit, 'band', 1500, 0.7)), 0, 1);
    add(dull, peaked(modes(hit, [[980, 0.006, 1], [1610, 0.004, 0.6], [2450, 0.003, 0.3]])), 0, 0.8);
    add(buffer, peaked(dull), 0.001, 0.45);
    add(buffer, tick(random, 0.12, { snap: 4200, ring: 2700, body: 1180 }), 0.036, 0.12);
  }, 0.42),
  // Backspace: the carriage stepping back a space, a light tick and its pawl settling just after.
  'typewriter-back': typed(0.09, 307, (buffer, random) => {
    add(buffer, tick(random, 0.08, { snap: 3700, ring: 2680, body: 640 }), 0.001, 1);
    add(buffer, tick(random, 0.07, { snap: 3700, ring: 2680, body: 640, tune: 1.08 }), 0.013, 0.4);
  }, 0.28),
  /*
   * The carriage return: the lever turning the platen a line (two ratchet clicks), the carriage sliding back with its
   * pawl skipping over the rack faster and faster, the margin stop's knock, and a small bright bell.
   */
  'typewriter-return': typed(0.85, 401, (buffer, random) => {
    add(buffer, tick(random, 0.05, { snap: 2700, ring: 1930, body: 430 }), 0.001, 0.75);
    add(buffer, tick(random, 0.05, { snap: 2900, ring: 2050, body: 450 }), 0.022, 0.6);
    for (let at = 0.045, gap = 0.013; at < 0.185; at += gap, gap = Math.max(0.0055, gap * 0.9)) {
      const swell = 0.3 + 0.2 * Math.min(1, (at - 0.045) / 0.06);
      add(buffer, tick(random, 0.05, { snap: 3400 * (1 + 0.06 * random()), ring: 2240, body: 560 }), at, swell * (0.85 + 0.15 * random()));
    }
    // The slide under the clicks: a rush of friction and a low roll, fading in as the carriage gathers speed.
    const slide = new Float64Array(buffer.length);
    for (let i = Math.round(0.04 * RATE); i < Math.round(0.202 * RATE); i++) {
      const t = i / RATE;
      slide[i] = random() * Math.min(1, (t - 0.04) / 0.05, (0.202 - t) / 0.012);
    }
    add(buffer, peaked(filter(slide, 'band', 1900, 0.6)), 0, 0.08);
    add(buffer, peaked(filter(slide, 'low', 320)), 0, 0.12);
    add(buffer, knock(random, 0.6, [[150, 0.025, 0.5], [312, 0.018, 0.8], [534, 0.013, 1], [884, 0.009, 0.6]], { decay: 0.0015, tone: 1300 }), 0.195, 0.55);
    add(buffer, tick(random, 0.05, { snap: 2300, ring: 1640, body: 380 }), 0.195, 0.5);
    // The bell: a small dome on D7 struck by a hammer; its two nearest partials beat slowly, as a real one shimmers.
    const ding = new Float64Array(buffer.length);
    const d7 = hz(NOTE.D7);
    const ring = { gain: 1, length: 0.65, attack: 0.0008 };
    bell(ding, 0.2, d7, { ...ring, decay: 0.26, partials: [[1, 1], [1.0038, 0.55]] });
    bell(ding, 0.2, d7, { ...ring, decay: 0.12, partials: [[2.41, 0.26], [2.413, 0.14]] });
    bell(ding, 0.2, d7, { ...ring, decay: 0.05, partials: [[4.13, 0.08], [6.2, 0.035]] });
    bell(ding, 0.2, d7, { ...ring, decay: 0.18, partials: [[0.561, 0.14]] });
    add(ding, peaked(filter(noise(random, 0.05, { attack: 0.00003, decay: 0.0002 }), 'high', 5000)), 0.2, 0.2);
    add(buffer, peaked(ding), 0, 0.42);
  }, 0.42),
};

// ── The tree, a run of right answers, and messages

/**
 * A droplet: a sine whose pitch springs up by `rise` over its first `glide` seconds and dies away fast, as a drop
 * landing on water or leaves does.
 */
function drop(buffer, start, freq, { gain = 0.5, decay = 0.045, rise = 1.7, glide = 0.03, length = 0.2 } = {}) {
  const from = Math.round(start * RATE);
  const n = Math.round(length * RATE);
  let phase = 0;
  for (let i = 0; i < n && from + i < buffer.length; i++) {
    const t = i / RATE;
    phase += (2 * Math.PI * freq * rise ** Math.min(1, t / glide)) / RATE;
    buffer[from + i] += gain * Math.min(1, t / 0.002) * Math.exp(-t / decay) * Math.sin(phase);
  }
}

/** Noise held at a steady level for `seconds`, faded in over `fadeIn` and out over `fadeOut`, for a trickle or a breeze. */
function hush(random, seconds, fadeIn, fadeOut) {
  const out = new Float64Array(Math.round(seconds * RATE));
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    out[i] = random() * Math.min(1, t / fadeIn, (seconds - t) / fadeOut);
  }
  return out;
}

/**
 * The tree's sounds are of the garden rather than of a bell, so they are told apart from a lesson's chimes: water
 * falling in drops, a seed settling into soil, leaves brushing. Its growing is the one rung moment, warmer and lower
 * than a finished lesson. A run of right answers is a bright flourish of its own, and the two message sounds are the
 * quietest of all, since a conversation can bring many.
 */
const MOMENTS = {
  // The water: a scatter of droplets of differing pitch over a soft trickle, about as long as the can pours.
  'tree-water': make(1.3, (buf) => {
    const random = seeded(503);
    add(buf, peaked(filter(filter(hush(random, 1.15, 0.15, 0.35), 'band', 2600, 0.7), 'high', 900)), 0.02, 0.12);
    const drops = [[0.04, 1180, 0.5], [0.16, 930, 0.42], [0.25, 1320, 0.36], [0.37, 1050, 0.45], [0.5, 1240, 0.3], [0.61, 880, 0.38], [0.74, 1400, 0.26], [0.86, 990, 0.3], [1.0, 1150, 0.2]];
    for (const [at, freq, gain] of drops) drop(buf, at, freq, { gain, rise: 1.55 + 0.3 * Math.abs(random()) });
  }, 0.36),
  // Growing: five notes climbing slowly and warmly, the last left to bloom, over a breath of leaves.
  'tree-grow': make(1.8, (buf) => {
    const random = seeded(607);
    const warm = [[1, 1], [2, 0.18], [3, 0.05]];
    [NOTE.G4, NOTE.A4, NOTE.C5, NOTE.D5].forEach((n, i) => bell(buf, i * 0.1, hz(n), { gain: 0.42, decay: 0.28, attack: 0.012, partials: warm }));
    bell(buf, 0.4, hz(NOTE.G5), { gain: 0.55, decay: 0.7, length: 1.35, attack: 0.02, partials: warm });
    bell(buf, 0.4, hz(NOTE.D5), { gain: 0.18, decay: 0.6, length: 1.2, attack: 0.03, partials: warm });
    add(buf, peaked(filter(hush(random, 0.9, 0.35, 0.45), 'band', 4200, 0.6)), 0.05, 0.05);
  }, 0.5),
  // Planting: a seed's small tick as it lands, a soft thump of soil, and a little earth settling after.
  'tree-plant': make(0.6, (buf) => {
    const random = seeded(709);
    add(buf, peaked(filter(noise(random, 0.03, { attack: 0.0002, decay: 0.0012 }), 'band', 2400, 1.4)), 0, 0.22);
    add(buf, knock(random, 0.4, [[96, 0.05, 1], [164, 0.035, 0.7], [251, 0.022, 0.4]], { decay: 0.004, tone: 700 }), 0.012, 1);
    add(buf, peaked(filter(noise(random, 0.25, { attack: 0.004, decay: 0.05 }), 'low', 1100)), 0.03, 0.18);
  }, 0.38),
  // Touched: a few leaves brushing past each other, the quietest sound the app makes.
  'tree-touch': make(0.5, (buf) => {
    const random = seeded(811);
    for (const [at, decay, gain] of [[0, 0.012, 1], [0.045, 0.018, 0.8], [0.1, 0.014, 0.65], [0.16, 0.02, 0.45], [0.24, 0.016, 0.3]]) {
      add(buf, peaked(filter(filter(noise(random, 0.12, { attack: 0.004, decay }), 'band', 3400 + 600 * random(), 0.7), 'high', 1500)), at, gain);
    }
  }, 0.14),
  // Refused: a gentle no for a garden thing let go where something else stands. A soft wooden knock and a lower one
  // after it, muffled and quick, never a buzzer.
  'tree-refuse': make(0.4, (buf) => {
    const random = seeded(919);
    add(buf, knock(random, 0.2, [[220, 0.03, 1], [370, 0.018, 0.4]], { decay: 0.003, tone: 900 }), 0, 1);
    add(buf, knock(random, 0.26, [[165, 0.04, 1], [277, 0.024, 0.35]], { decay: 0.003, tone: 800 }), 0.09, 0.95);
  }, 0.3),
  // Something picked: a soft pluck, the stalk's small snap under it. One picked soon after another plucks a note higher.
  ...Object.fromEntries(
    [NOTE.G5, NOTE.A5, NOTE.C6, NOTE.D6, NOTE.E6].map((n, i) => [
      `garden-pick-${i + 1}`,
      make(0.5, (buf) => {
        const random = seeded(1009 + i);
        bell(buf, 0.012, hz(n), { gain: 0.5, decay: 0.13, length: 0.42, attack: 0.003, partials: [[1, 1], [2, 0.2], [3, 0.05]] });
        bell(buf, 0.012, hz(n - 12), { gain: 0.16, decay: 0.09, length: 0.3, attack: 0.004, partials: [[1, 1]] });
        add(buf, knock(random, 0.08, [[1500, 0.006, 1], [2300, 0.004, 0.4]], { decay: 0.001, tone: 3000 }), 0, 0.14);
      }, 0.4),
    ]),
  ),
  // A finer look: three warm notes climbing to the octave, the last left to bloom, over a breath of leaves; gentler and
  // shorter than the tree growing, since it follows a raise the learner chose.
  'garden-look': make(1.4, (buf) => {
    const random = seeded(1103);
    const warm = [[1, 1], [2, 0.18], [3, 0.05]];
    [NOTE.C5, NOTE.E5].forEach((n, i) => bell(buf, i * 0.11, hz(n), { gain: 0.4, decay: 0.24, attack: 0.014, partials: warm }));
    bell(buf, 0.22, hz(NOTE.C6), { gain: 0.5, decay: 0.55, length: 1.1, attack: 0.02, partials: warm });
    bell(buf, 0.22, hz(NOTE.G5), { gain: 0.14, decay: 0.5, length: 1, attack: 0.03, partials: warm });
    add(buf, peaked(filter(hush(random, 0.7, 0.25, 0.4), 'band', 4200, 0.6)), 0.05, 0.04);
  }, 0.42),
  // A tile laid: a small flat stone set down on soil, a dull click with a little body; quiet, since a path is many.
  'garden-lay': make(0.3, (buf) => {
    const random = seeded(1201);
    add(buf, knock(random, 0.2, [[540, 0.012, 1], [910, 0.008, 0.6], [1460, 0.005, 0.3]], { decay: 0.0015, tone: 2200 }), 0, 1);
    add(buf, peaked(filter(noise(random, 0.12, { attack: 0.002, decay: 0.02 }), 'low', 1200)), 0.008, 0.2);
  }, 0.22),
  // A tile taken up: the same stone lifted, a lighter knock and a short brush of grit falling from it.
  'garden-lift': make(0.32, (buf) => {
    const random = seeded(1301);
    add(buf, knock(random, 0.16, [[720, 0.009, 1], [1210, 0.006, 0.5]], { decay: 0.0012, tone: 2600 }), 0, 0.8);
    add(buf, peaked(filter(filter(noise(random, 0.2, { attack: 0.01, decay: 0.05 }), 'band', 3000, 0.8), 'high', 1400)), 0.03, 0.25);
  }, 0.18),
  // Rain greeting a learner back: a soft shower fading in and away over two seconds, a few drops heard on the leaves.
  'garden-rain': make(2.3, (buf) => {
    const random = seeded(1409);
    add(buf, peaked(filter(filter(hush(random, 2.1, 0.5, 0.8), 'band', 3200, 0.5), 'high', 700)), 0.02, 0.22);
    add(buf, peaked(filter(hush(random, 2.1, 0.6, 0.9), 'low', 600)), 0.02, 0.06);
    for (let at = 0.2; at < 1.9; at += 0.11 + 0.12 * Math.abs(random())) {
      drop(buf, at, 900 + 500 * Math.abs(random()), { gain: 0.08 + 0.08 * Math.abs(random()), decay: 0.03, rise: 1.5 + 0.3 * Math.abs(random()) });
    }
  }, 0.26),
  // An animal come to visit: two soft, short calls, the second a little higher, as a small bird's from a hedge.
  'garden-visitor': make(0.7, (buf) => {
    drop(buf, 0, 1760, { gain: 0.5, rise: 1.25, glide: 0.05, decay: 0.05, length: 0.18 });
    drop(buf, 0.16, 1980, { gain: 0.55, rise: 1.3, glide: 0.06, decay: 0.07, length: 0.22 });
    drop(buf, 0.16, 3960, { gain: 0.06, rise: 1.3, glide: 0.06, decay: 0.04, length: 0.18 });
  }, 0.22),
  // The clay oven lit: a soft breath as the fire catches, then a few twigs crackling in it.
  'garden-oven': make(1.1, (buf) => {
    const random = seeded(1511);
    add(buf, peaked(filter(hush(random, 0.95, 0.12, 0.7), 'low', 520)), 0, 0.5);
    add(buf, peaked(filter(filter(hush(random, 0.7, 0.08, 0.55), 'band', 1500, 0.6), 'high', 500)), 0.02, 0.14);
    for (let at = 0.24; at < 0.95; at += 0.06 + 0.12 * Math.abs(random())) {
      add(buf, knock(random, 0.05, [[1500 + 900 * Math.abs(random()), 0.004, 1]], { decay: 0.0008, tone: 4200 }), at, 0.16 + 0.18 * Math.abs(random()));
    }
  }, 0.26),
  // The mill set to work: water falling onto the wheel, and the wood of it knocking softly as it begins to turn.
  'garden-mill': make(1.3, (buf) => {
    const random = seeded(1607);
    add(buf, peaked(filter(filter(hush(random, 1.2, 0.2, 0.6), 'band', 1300, 0.6), 'high', 350)), 0, 0.3);
    for (const [at, gain] of [[0.16, 0.5], [0.5, 0.6], [0.8, 0.5]]) {
      add(buf, knock(random, 0.16, [[210, 0.03, 1], [390, 0.018, 0.5], [640, 0.01, 0.25]], { decay: 0.003, tone: 900 }), at, gain);
    }
    for (let at = 0.1; at < 1.05; at += 0.13 + 0.1 * Math.abs(random())) drop(buf, at, 620 + 300 * Math.abs(random()), { gain: 0.1, decay: 0.04, rise: 1.6 });
  }, 0.26),
  // Five, ten, fifteen in a row: three bright notes rising on D, the last ringing with its octave.
  run: make(1.1, (buf) => {
    [NOTE.D6, NOTE.Fs6].forEach((n, i) => bell(buf, i * 0.07, hz(n), { gain: 0.42, decay: 0.16 }));
    bell(buf, 0.14, hz(NOTE.A6), { gain: 0.55, decay: 0.45, length: 0.95, partials: [[1, 1], [2, 0.4], [3, 0.08]] });
    bell(buf, 0.14, hz(NOTE.D6), { gain: 0.16, decay: 0.35, length: 0.8 });
  }, 0.5),
  // A message sent: one soft, round pop rising quickly, gone in a moment.
  'message-sent': make(0.3, (buf) => {
    drop(buf, 0, 520, { gain: 0.8, rise: 1.9, glide: 0.035, decay: 0.05 });
    drop(buf, 0, 1040, { gain: 0.12, rise: 1.9, glide: 0.035, decay: 0.03 });
  }, 0.24),
  // A message arriving in the open conversation: two soft, short notes, the second a little higher.
  'message-received': make(0.55, (buf) => {
    const round = [[1, 1], [2, 0.15]];
    bell(buf, 0, hz(NOTE.B5), { gain: 0.5, decay: 0.08, length: 0.3, partials: round });
    bell(buf, 0.095, hz(NOTE.E6), { gain: 0.55, decay: 0.14, length: 0.4, partials: round });
  }, 0.24),
};

/**
 * Encodes a WAV to AAC at 128 kbit/s. The fast coder, because the default one smears the first milliseconds of a note
 * that starts at once, as these do, into a click. Bit-exact, so the same sound always makes the same file.
 */
function writeM4a(path, wavData) {
  const args = ['-v', 'error', '-y', '-f', 'wav', '-i', 'pipe:0', '-c:a', 'aac', '-aac_coder', 'fast', '-b:a', '128k', '-ac', '1'];
  const done = spawnSync('ffmpeg', [...args, '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', path], { input: wavData });
  if (done.error || done.status !== 0) throw new Error(`could not encode ${path}: ${done.error?.message ?? done.stderr}`);
}

mkdirSync(OUT, { recursive: true });
const only = new Set(process.argv.slice(2));
for (const [name, data] of Object.entries({ ...SOUNDS, ...MOMENTS, ...TYPEWRITER })) {
  if (only.size > 0 && !only.has(name)) continue;
  const path = join(OUT, `${name}.m4a`);
  writeM4a(path, data);
  console.log(`${name}.m4a  ${(statSync(path).size / 1024).toFixed(1)} KB`);
}
