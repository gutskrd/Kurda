/**
 * Makes the phone's sound effects out of recordings of real things; nothing is synthesised. The chimes are short tunes
 * struck with mallets on wood and metal, with a long-necked lute, a frame drum and a small hand bell; the garden, the letters and the
 * shop are heard as what they are: water, leaves, soil, stone, fire, wings, paper, a coin; and writing in the
 * typewriter's face as the keys of a real machine. Where each recording comes from is in the README beside it
 * (scripts/recordings, scripts/typewriter).
 *
 * Everything stays short and quiet beside speech, and a miss is softer than a right answer, never a buzzer.
 *
 * Run from the repo root after changing a sound (it needs ffmpeg on the path):
 *
 *   node mobile/scripts/generate-sounds.mjs
 *   node mobile/scripts/generate-sounds.mjs potion     (only the sounds named)
 *
 * Writes mono AAC files (.m4a) to mobile/assets/sounds/, which both phones play natively at a fifth of a WAV's size, and
 * Kevok's own to web/src/games/flight/engine/sounds/, since that game is a page of the website the phone shows.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RATE = 44_100;
const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', 'assets', 'sounds');
const FLIGHT_OUT = join(HERE, '..', '..', 'web', 'src', 'games', 'flight', 'engine', 'sounds');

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

/** Adds `signal` into `buffer` from `at` seconds, at `gain`. */
function add(buffer, signal, at, gain) {
  const from = Math.round(at * RATE);
  for (let i = 0; i < signal.length && from + i < buffer.length; i++) buffer[from + i] += gain * signal[i];
}

/** A recording in one of the script's folders, as samples. */
function recording(folder, name) {
  const file = join(HERE, folder, `${name}.flac`);
  const read = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', `${RATE}`, '-f', 'f32le', 'pipe:1'], { maxBuffer: 1 << 26 });
  if (read.error || read.status !== 0) throw new Error(`could not read ${file}: ${read.error?.message ?? read.stderr}`);
  const samples = new Float64Array(read.stdout.length / 4);
  for (let i = 0; i < samples.length; i++) samples[i] = read.stdout.readFloatLE(i * 4);
  return samples;
}

/** `seconds` of `signal` from `from`, faded in over `rise` and out over `fall`, freed of rumble no phone speaker plays. */
function cut(signal, from, seconds, rise, fall) {
  const start = Math.round(from * RATE);
  const n = Math.round(seconds * RATE);
  const part = filter(signal.slice(start, start + n), 'high', 70);
  return part.map((v, i) => v * Math.min(1, i / RATE / rise) * Math.min(1, (n - i) / RATE / fall) ** 2);
}

/** How strong the strongest hundredth of a second of `signal` is, which is how loud a knock is heard. */
function force(signal) {
  const span = Math.round(0.01 * RATE);
  let [sum, most] = [0, 0];
  for (let i = 0; i < signal.length; i++) {
    sum += signal[i] ** 2 - (i >= span ? signal[i - span] ** 2 : 0);
    most = Math.max(most, sum);
  }
  return Math.sqrt(most / span);
}

/** `signal` at the `wanted` force, keeping the share `own` of what it was struck harder or softer by; the sharpest peaks are rounded off. */
function weighed(signal, wanted, own = 0) {
  const gain = (wanted / force(signal)) ** (1 - own) * (wanted / TYPICAL) ** own;
  return signal.map((v) => 0.8 * Math.tanh((v * gain) / 0.8));
}

// ── The typewriter's keys

/** The strikes stand one after another in keys.flac, each in a slot of its own with the blow this far into it. */
const SLOT = 0.28;
const BLOW = 0.05;
const LETTERS = 10;
const SPACES = 3;
/** What a letter is typically struck with in that recording. */
const TYPICAL = 0.13;

const keys = recording('typewriter', 'keys');
/** The key in a slot. Its sound begins a moment before the blow, as the type bar flies: enough to hear it, too little to lag. */
const key = (slot, wanted, own) => wav(weighed(cut(keys, slot * SLOT + BLOW - 0.009, 0.225, 0.005, 0.09), wanted, own));

/**
 * The carriage return: the lever's clicks feed the paper a line, the carriage runs back and knocks against its stop as
 * the head on the screen arrives, and it settles, under the bell of the line's end.
 */
function carriageReturn() {
  const run = recording('typewriter', 'return');
  const buffer = new Float64Array(Math.round(0.95 * RATE));
  add(buffer, cut(run, 0.02, 0.13, 0.004, 0.03), 0, 1.6);
  add(buffer, cut(run, 0.4, 0.6, 0.05, 0.25), 0.075, 1);
  const played = weighed(buffer, 0.15);
  add(played, weighed(cut(recording('typewriter', 'bell'), 0, 0.75, 0.001, 0.5), 0.075), 0.004, 1);
  return wav(played);
}

const TYPEWRITER = {
  ...Object.fromEntries(Array.from({ length: LETTERS }, (_, i) => [`typewriter-key-${i + 1}`, key(i, 0.12, 0.35)])),
  ...Object.fromEntries(Array.from({ length: SPACES }, (_, i) => [`typewriter-space-${i + 1}`, key(LETTERS + i, 0.1, 0.35)])),
  // Taking a letter back is the lightest key of all.
  'typewriter-back': key(LETTERS + SPACES, 0.06),
  'typewriter-return': carriageReturn(),
};

// ── The band: mallets, a lute, a frame drum and a bell

const heard = new Map();
/** A recording of the band or of the village, read once. */
function take(name) {
  if (!heard.has(name)) heard.set(name, recording('recordings', name));
  return heard.get(name);
}

/**
 * Plays a recording into `buffer` from `at` seconds: `from` and `seconds` choose the part, `rise` and `fall` fade it,
 * `low` muffles what lies above it, and `speed` plays it slower and deeper, or faster and higher.
 */
function play(buffer, name, at, gain, { from = 0, seconds = 9, rise = 0.002, fall = 0.06, low = 0, speed = 1 } = {}) {
  let sound = take(name);
  if (speed !== 1) {
    const whole = sound;
    sound = Float64Array.from({ length: Math.floor(whole.length / speed) - 1 }, (_, i) => {
      const x = i * speed;
      const k = Math.floor(x);
      return whole[k] + (whole[k + 1] - whole[k]) * (x - k);
    });
  }
  let part = cut(sound, from, Math.min(seconds, sound.length / RATE - from), rise, fall);
  if (low) part = filter(part, 'low', low);
  add(buffer, part, at, gain);
}

/** A string of the lute plucked at `at` and left to ring for `ring` seconds, then stopped as a finger stops it. */
const pluck = (buffer, note, at, gain, ring = 1.4, low = 0) => play(buffer, `lute-${note}`, at, gain, { seconds: ring, fall: Math.min(0.5, ring * 0.6), low });

/**
 * How loud `signal` is heard on a phone: its strongest tenth of a second, without the depths a phone's small speaker
 * does not play. Every sound names the loudness it wants, so a drum and a leaf are balanced by ear and not by peak.
 */
function loudness(signal) {
  const bright = filter(signal, 'high', 250);
  const span = Math.round(0.1 * RATE);
  let [sum, most] = [0, 0];
  for (let i = 0; i < bright.length; i++) {
    sum += bright[i] ** 2 - (i >= span ? bright[i - span] ** 2 : 0);
    most = Math.max(most, sum);
  }
  return Math.sqrt(most / span);
}

/** A sound of `seconds`, drawn by `draw`, brought to `level`, its sharpest peaks rounded off and its last 40 ms faded. */
function make(seconds, level, draw) {
  const buffer = new Float64Array(Math.round(seconds * RATE));
  draw(buffer);
  const gain = level / loudness(buffer);
  const fade = Math.round(0.04 * RATE);
  return wav(buffer.map((v, i) => 0.8 * Math.tanh((v * gain) / 0.8) * Math.min(1, (buffer.length - i) / fade)));
}

/**
 * The mallets: a marimba for the knock of wood, a vibraphone for the warmth that stays, and a glockenspiel for a little
 * light on top. Each was recorded at a few pitches (in hertz); a note between them is the nearest one played faster or slower.
 */
const MALLETS = {
  marimba: { c5: 524.6, g5: 783, b5: 987.9, f6: 1395.2, c7: 2093.8 },
  vibraphone: { d5: 587.4, a5: 880, e6: 1318.5 },
  glockenspiel: { g6: 1578.9, c7: 2112 },
};

const STEPS = { c: 0, cs: 1, d: 2, ds: 3, e: 4, f: 5, fs: 6, g: 7, gs: 8, a: 9, as: 10, b: 11 };
/** The pitch of a note written as `fs5`. */
const pitch = (note) => 440 * 2 ** ((STEPS[note.slice(0, -1)] - 9) / 12 + Number(note.slice(-1)) - 4);

/** A mallet struck at `at`, its sound stopped after `ring` seconds and muffled above `low`. */
function strike(buffer, mallet, note, at, gain, ring, low = 0) {
  const wanted = pitch(note);
  const [taken, from] = Object.entries(MALLETS[mallet]).reduce((best, next) => (Math.abs(Math.log(next[1] / wanted)) < Math.abs(Math.log(best[1] / wanted)) ? next : best));
  play(buffer, `${mallet}-${taken}`, at, gain, { seconds: ring, rise: 0.001, fall: ring * 0.7, low, speed: wanted / from });
}

/** A note of the lessons: wood and warmth struck as one. */
function sing(buffer, note, at, gain, ring) {
  strike(buffer, 'marimba', note, at, gain, Math.min(ring, 0.5));
  strike(buffer, 'vibraphone', note, at, gain * 0.6, ring);
}

/** A right answer: two notes climbing a fourth or a fifth, a step higher with each answer in a run, up to the fourth. */
const CORRECT = [
  ['a5', 'd6', 'd5'],
  ['b5', 'e6', 'e5'],
  ['cs6', 'fs6', 'fs5'],
  ['d6', 'a6', 'a5'],
];

const TUNES = {
  ...Object.fromEntries(
    CORRECT.map(([first, second, under], i) => [
      `correct-${i + 1}`,
      make(0.7, 0.15, (to) => {
        sing(to, first, 0, 0.7, 0.24);
        sing(to, second, 0.09, 1, 0.6);
        // An octave under the second note, for its warmth, and a glint over it.
        strike(to, 'vibraphone', under, 0.09, 0.5, 0.6);
        strike(to, 'glockenspiel', second, 0.09, 0.14, 0.5);
      }),
    ]),
  ),
  // A miss: two soft low knocks on wood, the second a little lower, and nothing left ringing. Quiet and short.
  wrong: make(0.42, 0.055, (to) => {
    strike(to, 'marimba', 'f5', 0, 0.8, 0.16, 1400);
    strike(to, 'marimba', 'd5', 0.13, 1, 0.28, 1200);
    play(to, 'drum-low-soft', 0.13, 0.35);
  }),
  // A lesson finished: a run up to the keynote, a breath, and the answer above it over the whole chord, drum and all.
  complete: make(2.4, 0.18, (to) => {
    ['d5', 'fs5', 'a5'].forEach((note, i) => sing(to, note, i * 0.1, 0.6 + 0.08 * i, 0.4));
    sing(to, 'd6', 0.3, 0.9, 0.6);
    sing(to, 'e6', 0.52, 0.6, 0.2);
    sing(to, 'fs6', 0.64, 1, 1.7);
    ['d5', 'a5', 'd6'].forEach((note, i) => strike(to, 'vibraphone', note, 0.64 + 0.012 * i, 0.55, 1.7));
    ['d5', 'a5'].forEach((note) => strike(to, 'marimba', note, 0.64, 0.6, 0.6));
    // The lute answers under it, and the glockenspiel climbs away.
    pluck(to, 'd4', 0.64, 0.5, 1.6);
    pluck(to, 'a4', 0.655, 0.35, 1.5);
    ['a6', 'd7'].forEach((note, i) => strike(to, 'glockenspiel', note, 0.82 + 0.1 * i, 0.16, 1.2));
    for (const [at, gain] of [[0, 0.35], [0.3, 0.5], [0.64, 0.75]]) play(to, 'drum-low', at, gain);
    for (const [at, gain] of [[0.46, 0.14], [0.52, 0.2], [0.58, 0.16]]) play(to, 'drum-high', at, gain);
  }),
  // Something earned (a goal met, a streak kept, a badge, a gift opened): three quick notes and the bell over them.
  reward: make(1.5, 0.14, (to) => {
    ['d6', 'fs6', 'a6'].forEach((note, i) => sing(to, note, i * 0.075, 0.7 + 0.1 * i, i === 2 ? 1.2 : 0.4));
    strike(to, 'vibraphone', 'd5', 0.15, 0.6, 1.2);
    strike(to, 'glockenspiel', 'd7', 0.27, 0.2, 1.1);
    play(to, 'bell', 0.27, 0.25, { fall: 0.7, speed: 1.0688 });
  }),
  // Five, ten, fifteen in a row: the drum rolls and the notes run up after it.
  run: make(1, 0.16, (to) => {
    [0, 0.06, 0.12].forEach((at, i) => play(to, 'drum-high', at, 0.16 + 0.07 * i));
    ['d6', 'e6', 'fs6', 'a6'].forEach((note, i) => sing(to, note, 0.06 + i * 0.065, 0.7 + 0.1 * i, i === 3 ? 0.7 : 0.2));
    strike(to, 'vibraphone', 'a5', 0.255, 0.5, 0.7);
    play(to, 'drum-low', 0.255, 0.55);
  }),
  // A game or a practice round over, won or not: three notes coming home to the keynote, warm and unhurried.
  round: make(1.4, 0.11, (to) => {
    sing(to, 'fs5', 0, 0.7, 0.35);
    sing(to, 'e5', 0.15, 0.7, 0.35);
    sing(to, 'd5', 0.3, 0.9, 1.1);
    strike(to, 'vibraphone', 'a5', 0.315, 0.4, 1);
    play(to, 'drum-low', 0.3, 0.45);
  }),
  // A potion drunk and the hearts filled: poured into a glass, and three notes rising.
  potion: make(1.4, 0.14, (to) => {
    play(to, 'water-glass', 0, 0.9, { from: 0.25, seconds: 0.62, fall: 0.2 });
    ['a5', 'cs6', 'e6'].forEach((note, i) => sing(to, note, 0.36 + i * 0.1, 0.8, i === 2 ? 0.8 : 0.3));
  }),
  // A message sent, and one arriving in the open conversation: one short knock, and two. The quietest tunes of all,
  // since a conversation can bring many.
  'message-sent': make(0.2, 0.06, (to) => strike(to, 'marimba', 'd6', 0, 1, 0.18, 2600)),
  'message-received': make(0.42, 0.065, (to) => {
    strike(to, 'marimba', 'fs5', 0, 0.8, 0.16, 2600);
    strike(to, 'marimba', 'a5', 0.1, 0.9, 0.3, 2600);
  }),
};

// ── The village: the garden, the letters, the shop

const VILLAGE = {
  // Paint poured into a colouring picture, up to a dozen times in a round and beside a spoken word: short, round and quiet.
  paint: make(0.75, 0.032, (to) => play(to, 'pour-soft', 0, 1, { seconds: 0.75, rise: 0.08, fall: 0.25, low: 1400 })),
  // The tree watered, about as long as the can pours.
  'tree-water': make(1.4, 0.09, (to) => play(to, 'water-poured', 0, 1, { from: 0.1, seconds: 1.35, rise: 0.1, fall: 0.5 })),
  // Grown a stage: five warm notes climbing over a breath of leaves, the last left to ring.
  'tree-grow': make(1.9, 0.15, (to) => {
    play(to, 'leaves', 0, 0.16, { seconds: 1.1, rise: 0.3, fall: 0.6 });
    ['d4', 'e4', 'fs4', 'a4'].forEach((note, i) => pluck(to, note, i * 0.11, 0.7, 0.45));
    pluck(to, 'd5', 0.44, 1, 1.4);
    pluck(to, 'd4', 0.455, 0.6, 1.4);
  }),
  // A tree planted or a kind bought: a spade's worth of soil, and a little more falling after it.
  'tree-plant': make(0.75, 0.05, (to) => {
    play(to, 'soil', 0, 0.9, { low: 3000, fall: 0.2 });
    play(to, 'step-soil', 0.24, 0.6, { low: 1500, fall: 0.12 });
  }),
  // The tree touched: a few leaves brushing past each other, the quietest sound the app makes.
  'tree-touch': make(0.5, 0.02, (to) => play(to, 'leaves-hand', 0, 1, { from: 0.02, seconds: 0.48, rise: 0.01, fall: 0.25 })),
  // Refused a square something else stands on: two soft taps on wood, the second lower.
  'tree-refuse': make(0.42, 0.05, (to) => {
    play(to, 'wood', 0, 1, { from: 0.03, seconds: 0.2, low: 1800 });
    play(to, 'wood', 0.1, 1, { from: 0.03, seconds: 0.28, low: 1500, speed: 0.84 });
  }),
  // Something picked: the stalk's small snap and a string, a note higher with each picked soon after.
  ...Object.fromEntries(
    ['a4', 'b4', 'd5', 'e5', 'fs5'].map((note, i) => [
      `garden-pick-${i + 1}`,
      make(0.42, 0.13, (to) => {
        play(to, 'twig', 0, 0.3, { from: 0.02, seconds: 0.08, fall: 0.04 });
        pluck(to, note, 0.02, 1, 0.36);
      }),
    ]),
  ),
  // A finer look: three notes climbing, gentler than the tree growing, since it follows a raise the learner chose.
  'garden-look': make(1.3, 0.15, (to) => {
    pluck(to, 'd4', 0, 0.8, 0.4);
    pluck(to, 'a4', 0.12, 0.8, 0.4);
    pluck(to, 'd5', 0.24, 1, 1);
  }),
  // A stone laid on a path, and one taken up with a little grit falling from it.
  'garden-lay': make(0.26, 0.028, (to) => play(to, 'stone', 0, 1, { low: 3200, speed: 0.8, fall: 0.08 })),
  'garden-lift': make(0.36, 0.028, (to) => {
    play(to, 'stone', 0, 0.7, { low: 4200, fall: 0.06 });
    play(to, 'pebbles', 0.05, 0.4, { from: 0.1, seconds: 0.28, rise: 0.02, fall: 0.2 });
  }),
  // Rain greeting a learner back after a week away.
  'garden-rain': make(2.5, 0.055, (to) => play(to, 'rain', 0, 1, { from: 0.1, seconds: 2.45, rise: 0.5, fall: 0.9 })),
  // An animal come to visit: a great tit calling twice from the hedge.
  'garden-visitor': make(0.62, 0.07, (to) => play(to, 'bird', 0, 1, { from: 0.0, seconds: 0.6, fall: 0.08 })),
  // The clay oven lit: a match struck, and the fire catching.
  'garden-oven': make(1.7, 0.06, (to) => {
    play(to, 'match', 0, 0.3, { seconds: 0.4, fall: 0.25, low: 5000 });
    play(to, 'fire', 0.12, 1, { seconds: 1.55, rise: 0.25, fall: 0.6 });
  }),
  // The mill set to work: water over the wheel, and its wood knocking as it begins to turn.
  'garden-mill': make(1.6, 0.05, (to) => {
    play(to, 'stream', 0, 0.8, { seconds: 1.55, rise: 0.2, fall: 0.6 });
    for (const [at, gain] of [[0.2, 0.3], [0.62, 0.4], [1.0, 0.3]]) play(to, 'wood', at, gain, { from: 0.03, low: 1400, speed: 0.7 });
  }),
  // A letter folded and sealed: paper under the hand, and the seal pressed on.
  'letter-seal': make(0.8, 0.055, (to) => {
    play(to, 'paper-hand', 0, 0.9, { seconds: 0.46, fall: 0.18 });
    play(to, 'drum-low-soft', 0.44, 0.7, { low: 420 });
  }),
  // The letter's pigeon taking off, and coming down.
  'letter-away': make(1.9, 0.06, (to) => play(to, 'wings', 0, 1, { seconds: 1.85, rise: 0.04, fall: 0.9 })),
  'letter-here': make(0.8, 0.055, (to) => play(to, 'wings', 0, 1, { from: 1.1, seconds: 0.75, rise: 0.15, fall: 0.35 })),
  // A post on its way: the paper let go, and the air it cuts.
  'post-away': make(0.6, 0.06, (to) => {
    play(to, 'paper', 0, 0.35, { from: 0.02, seconds: 0.2, fall: 0.1 });
    play(to, 'whoosh', 0.12, 1, { low: 3400, speed: 0.8, fall: 0.25 });
  }),
  // A gift handed over: its paper, and one string.
  'gift-away': make(1.0, 0.09, (to) => {
    play(to, 'paper-hand', 0, 0.3, { seconds: 0.4, fall: 0.2 });
    pluck(to, 'fs5', 0.3, 0.9, 0.65);
    pluck(to, 'd5', 0.31, 0.6, 0.65);
  }),
  // Something bought in the shop: a coin set down on wood. One coin, never a shower of them.
  bought: make(0.75, 0.07, (to) => play(to, 'coin', 0, 1, { from: 0.02, seconds: 0.72, fall: 0.4, low: 7000 })),
};

// ── Kevok: what the pigeon hears

/** Seconds of wind before it repeats, and how much of its neighbour each end carries, so the page can loop between them. */
const WIND_SECONDS = 5;
const WIND_SEAM = 0.15;

/** The wind as a loop without a seam: its end faded into what came before its start, with a little of the loop on either side. */
function wind() {
  const whole = filter(take('wind'), 'low', 900);
  const n = WIND_SECONDS * RATE;
  const mixed = Math.round(0.8 * RATE);
  const round = whole.slice(0, n);
  for (let i = 0; i < mixed; i++) {
    const t = i / mixed;
    round[i] = whole[i] * Math.sin((t * Math.PI) / 2) + whole[n + i] * Math.cos((t * Math.PI) / 2);
  }
  const seam = Math.round(WIND_SEAM * RATE);
  const looped = Float64Array.from({ length: n + 2 * seam }, (_, i) => round[(i - seam + n) % n]);
  const most = looped.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  return wav(looped.map((v) => (v / most) * 0.8));
}

const FLIGHT = {
  wind: wind(),
  // One low string and one high, which the page plays faster for every step a streak climbs.
  'string-low': make(1.3, 0.2, (to) => pluck(to, 'd5', 0, 1, 1.3)),
  'string-high': make(1.1, 0.2, (to) => pluck(to, 'a5', 0, 1, 1.1)),
  miss: make(0.45, 0.12, (to) => pluck(to, 'g4', 0, 1, 0.4, 900)),
  rush: make(0.6, 0.2, (to) => play(to, 'whoosh', 0, 1, { low: 3400, speed: 0.75, fall: 0.25 })),
  coo: make(1.9, 0.2, (to) => play(to, 'wood-pigeon', 0, 1, { seconds: 1.85, fall: 0.3 })),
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

const only = new Set(process.argv.slice(2));
for (const [folder, sounds] of [[OUT, { ...TUNES, ...VILLAGE, ...TYPEWRITER }], [FLIGHT_OUT, FLIGHT]]) {
  mkdirSync(folder, { recursive: true });
  for (const [name, data] of Object.entries(sounds)) {
    if (only.size > 0 && !only.has(name)) continue;
    const path = join(folder, `${name}.m4a`);
    writeM4a(path, data);
    console.log(`${name}.m4a  ${(statSync(path).size / 1024).toFixed(1)} KB`);
  }
}
