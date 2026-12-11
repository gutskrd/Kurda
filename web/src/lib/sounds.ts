/**
 * The website's chimes, synthesised with Web Audio from the same notes as the phone's (mobile/src/feedback/sounds.ts
 * and the generator beside it):
 *
 *   correct           two bright notes a fifth apart, a step higher for each answer in a run (`step` 0–3)
 *   wrong             two low, muffled, quieter notes
 *   complete          four notes rising to the octave, the last left to ring
 *   reward            three quick high notes over a low shimmer, for a streak kept today
 *   run               five, ten, fifteen… right in a row: three bright notes rising on D
 *   potion            a potion drunk in a lesson: three bell notes rising on E, then a faint high shimmer
 *   tree-water        the tree watered: droplets over a soft trickle
 *   tree-grow         the tree grown a stage: five warm notes climbing over a breath of leaves
 *   tree-plant        a tree planted or a kind bought: a seed settling into soil
 *   tree-touch        the tree touched: leaves brushing, the quietest of all
 *   tree-refuse       a garden thing refused a square something else stands on: two soft wooden knocks, falling
 *   tree-step         a carried garden thing come over a free square: a dry tick, barely there, where a phone would tap
 *   garden-raise      a garden thing raised a level: two warm notes a fourth apart
 *   garden-look       a raise that brings a new look: three notes opening out, the last left to ring
 *   garden-tile       a tile laid on a square: a soft stone set down, as quiet as a step
 *   garden-lift       a tile taken up: a small hollow lift
 *   garden-rain       rain welcoming a learner back: a short soft patter
 *   garden-visitor    an animal come to visit: two soft high notes, like a call from the hedge
 *   message-sent      a message the server took: one soft pop (`playMessageSound`)
 *   message-received  someone else's message arriving in the open conversation: two soft notes
 *
 * Only played in response to something done here (browsers block other autoplay), never with the tab hidden, never
 * two chimes within 90 ms, and not when Lesson sounds is off in Settings on this device; the message sounds follow
 * Message sounds instead. A touch of the tree, a tile laid or taken up and the message sounds keep their own pace
 * (`OWN_PACE`), so they never swallow a chime.
 */
export type LessonSound =
  | 'correct'
  | 'wrong'
  | 'complete'
  | 'reward'
  | 'run'
  | 'potion'
  | 'tree-water'
  | 'tree-grow'
  | 'tree-plant'
  | 'tree-touch'
  | 'tree-refuse'
  | 'tree-step'
  | 'garden-raise'
  | 'garden-look'
  | 'garden-tile'
  | 'garden-lift'
  | 'garden-rain'
  | 'garden-visitor';
export type MessageSound = 'message-sent' | 'message-received';

const KEY = 'hevalo_lesson_sounds';

/** Settings → Sounds → Lesson sounds; on unless turned off on this device. */
export function lessonSoundsOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

const soundListeners = new Set<() => void>();

export function setLessonSounds(on: boolean): void {
  try {
    if (on) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, 'off');
  } catch {
    // Private browsing without storage: the choice lasts as long as the page.
  }
  for (const listener of soundListeners) listener();
}

/** Tells `listener` whenever lesson sounds are turned on or off, so Settings' tile and switch agree (`useSyncExternalStore`). */
export function subscribeLessonSounds(listener: () => void): () => void {
  soundListeners.add(listener);
  return () => {
    soundListeners.delete(listener);
  };
}

const AUTOPLAY_KEY = 'hevalo_autoplay_audio';

/**
 * Settings → Sounds → Play pronunciations automatically: each exercise's Kurdish line plays as it appears, and the
 * answer's recording a moment after the verdict. On unless turned off on this device; it is lesson audio, not a chime,
 * so the lesson sounds switch does not affect it.
 */
export function autoplayOn(): boolean {
  try {
    return localStorage.getItem(AUTOPLAY_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setAutoplay(on: boolean): void {
  try {
    if (on) localStorage.removeItem(AUTOPLAY_KEY);
    else localStorage.setItem(AUTOPLAY_KEY, 'off');
  } catch {
    // Private browsing without storage: the choice lasts as long as the page.
  }
}

const VOICES_KEY = 'hevalo_character_voices';

/**
 * Settings → Sounds → Character voices: Hevalo and Xezo say a short recorded line at moments (characters/reactions.ts).
 * On unless turned off on this device; with lesson sounds off they are quiet too.
 */
export function characterVoicesOn(): boolean {
  try {
    return localStorage.getItem(VOICES_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setCharacterVoices(on: boolean): void {
  try {
    if (on) localStorage.removeItem(VOICES_KEY);
    else localStorage.setItem(VOICES_KEY, 'off');
  } catch {
    // Private browsing without storage: the choice lasts as long as the page.
  }
}

const MESSAGES_KEY = 'hevalo_message_sounds';

/**
 * Settings → Sounds → Message sounds: a soft pop when a message is sent and two soft notes when one arrives in the open
 * conversation. On unless turned off on this device, apart from Lesson sounds.
 */
export function messageSoundsOn(): boolean {
  try {
    return localStorage.getItem(MESSAGES_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setMessageSounds(on: boolean): void {
  try {
    if (on) localStorage.removeItem(MESSAGES_KEY);
    else localStorage.setItem(MESSAGES_KEY, 'off');
  } catch {
    // Private browsing without storage: the choice lasts as long as the page.
  }
}

/** Semitones from A4 to Hz. */
const hz = (n: number): number => 440 * 2 ** (n / 12);

/** A right answer's two notes by position in a run: E5–B5, F♯5–C♯6, G♯5–D♯6, B5–F♯6. */
const CORRECT_NOTES: readonly (readonly [number, number])[] = [
  [hz(7), hz(14)],
  [hz(9), hz(16)],
  [hz(11), hz(18)],
  [hz(14), hz(21)],
];

type AudioCtor = typeof AudioContext;
let ctx: AudioContext | null = null;
let last = 0;
const lastOf = new Map<LessonSound | MessageSound, number>();
/**
 * Sounds paced apart from the chimes, in milliseconds: poking the tree again and again rustles at most this often, and
 * a busy conversation is heard once a second rather than with every message.
 */
const OWN_PACE: Partial<Record<LessonSound | MessageSound, number>> = {
  'tree-touch': 700,
  'tree-step': 80,
  'garden-tile': 80,
  'garden-lift': 80,
  'message-sent': 90,
  'message-received': 1000,
};
const listeners = new Set<(sound: string) => void>();

function context(): AudioContext | null {
  const Ctor: AudioCtor | undefined =
    (window as unknown as { AudioContext?: AudioCtor }).AudioContext ??
    (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
  if (!Ctor) return null;
  ctx ??= new Ctor();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** One struck note: a sine with a quieter octave (none when muffled), a 6 ms rise and a soft fall. */
function bell(c: AudioContext, at: number, freq: number, level: number, tail: number, octave = 0.3): void {
  for (const [mult, amp] of [
    [1, 1],
    [2, octave],
  ] as const) {
    if (amp === 0) continue;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq * mult;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level * amp, at + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + tail);
    osc.connect(gain).connect(c.destination);
    osc.start(at);
    osc.stop(at + tail + 0.05);
  }
}

/** A droplet or a pop: a sine that springs up by `rise` over its first `glide` seconds and dies away fast. */
function drop(c: AudioContext, at: number, freq: number, level: number, { rise = 1.7, glide = 0.03, tail = 0.15 } = {}): void {
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, at);
  osc.frequency.exponentialRampToValueAtTime(freq * rise, at + glide);
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(level, at + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + tail);
  osc.connect(gain).connect(c.destination);
  osc.start(at);
  osc.stop(at + tail + 0.05);
}

let noiseBuffer: AudioBuffer | null = null;

/**
 * Filtered noise from `at` for `length` seconds, rising over `rise` and falling over the rest, for a trickle, a breath
 * of leaves or soil: `type` and `freq` set the filter, as in the generator.
 */
function hush(c: AudioContext, at: number, length: number, level: number, type: BiquadFilterType, freq: number, { rise = 0.004, q = 0.7 } = {}): void {
  if (!noiseBuffer || noiseBuffer.sampleRate !== c.sampleRate) {
    noiseBuffer = c.createBuffer(1, Math.round(c.sampleRate * 1.5), c.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const source = c.createBufferSource();
  source.buffer = noiseBuffer;
  const filter = c.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const gain = c.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(level, at + rise);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  source.connect(filter).connect(gain).connect(c.destination);
  source.start(at);
  source.stop(at + length + 0.05);
}

/** Lets a sound through if its pace allows, telling the listeners; false if it is to stay quiet. */
function allowed(sound: LessonSound | MessageSound, name: string): boolean {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return false;
  const now = Date.now();
  const pace = OWN_PACE[sound];
  if (pace !== undefined) {
    if (now - (lastOf.get(sound) ?? 0) < pace) return false;
    lastOf.set(sound, now);
  } else {
    if (now - last < 90) return false;
    last = now;
  }
  for (const l of listeners) l(name);
  return true;
}

/** The chime's name, as tests hear it. */
export function soundName(sound: LessonSound, step = 0): string {
  return sound === 'correct' ? `correct-${Math.min(4, Math.max(1, step + 1))}` : sound;
}

export function playLessonSound(sound: LessonSound, step = 0): void {
  if (!lessonSoundsOn() || !allowed(sound, soundName(sound, step))) return;
  try {
    const c = context();
    if (!c) return;
    const at = c.currentTime + 0.02;
    if (sound === 'correct') {
      const [a, b] = CORRECT_NOTES[Math.min(3, Math.max(0, step))]!;
      bell(c, at, a, 0.1, 0.45);
      bell(c, at + 0.085, b, 0.12, 0.8);
    } else if (sound === 'wrong') {
      bell(c, at, hz(-12), 0.09, 0.35, 0.05);
      bell(c, at + 0.11, hz(-16), 0.09, 0.45, 0.05);
    } else if (sound === 'reward') {
      // G6, B6, D7 a beat apart, then the G an octave under the first (mobile/scripts/generate-sounds.mjs).
      [hz(22), hz(26), hz(29)].forEach((f, i) => bell(c, at + i * 0.06, f, 0.07, 0.25));
      bell(c, at + 0.18, hz(10), 0.06, 0.5);
    } else if (sound === 'run') {
      // D6 and F♯6 quickly, then A6 ringing with its octave over a quiet D6.
      [hz(17), hz(21)].forEach((f, i) => bell(c, at + i * 0.07, f, 0.08, 0.3));
      bell(c, at + 0.14, hz(24), 0.1, 0.8, 0.4);
      bell(c, at + 0.14, hz(17), 0.03, 0.6);
    } else if (sound === 'potion') {
      // E5, G♯5, B5 a beat apart, each with a quieter octave and ringing ~350 ms, then B6 as a faint shimmer.
      [hz(7), hz(11), hz(14)].forEach((f, i) => bell(c, at + i * 0.11, f, 0.07, 0.35, 0.25));
      bell(c, at + 0.33, hz(26), 0.007, 0.25, 0);
    } else if (sound === 'tree-water') {
      hush(c, at, 1.15, 0.025, 'bandpass', 2600, { rise: 0.15 });
      for (const [when, freq, level] of WATER_DROPS) drop(c, at + when, freq, level, { rise: 1.6 });
    } else if (sound === 'tree-grow') {
      // G4, A4, C5, D5 climbing, then G5 left to bloom over a quiet D5 and a breath of leaves.
      [hz(-2), hz(0), hz(3), hz(5)].forEach((f, i) => bell(c, at + i * 0.1, f, 0.08, 0.5, 0.18));
      bell(c, at + 0.4, hz(10), 0.1, 1.3, 0.18);
      bell(c, at + 0.4, hz(5), 0.035, 1.1, 0.18);
      hush(c, at + 0.05, 0.9, 0.012, 'bandpass', 4200, { rise: 0.35, q: 0.6 });
    } else if (sound === 'tree-plant') {
      // A seed's small tick, a soft low thump of soil, and a little earth settling.
      hush(c, at, 0.03, 0.02, 'bandpass', 2400, { q: 1.4 });
      [96, 164, 251].forEach((f, i) => bell(c, at + 0.012, f, [0.14, 0.09, 0.05][i]!, [0.2, 0.15, 0.1][i]!, 0));
      hush(c, at + 0.03, 0.25, 0.03, 'lowpass', 1100);
    } else if (sound === 'tree-touch') {
      for (const [when, length, level] of LEAVES) hush(c, at + when, length, level, 'bandpass', 3400 + Math.random() * 600);
    } else if (sound === 'tree-step') {
      hush(c, at, 0.025, 0.008, 'bandpass', 2600, { rise: 0.002, q: 1.2 });
    } else if (sound === 'tree-refuse') {
      // A gentle no: a soft wooden knock and a lower one after it, muffled and quick, never a buzzer.
      hush(c, at, 0.04, 0.025, 'lowpass', 900);
      [220, 370].forEach((f, i) => bell(c, at, f, [0.1, 0.04][i]!, [0.12, 0.08][i]!, 0));
      hush(c, at + 0.09, 0.05, 0.022, 'lowpass', 800);
      [165, 277].forEach((f, i) => bell(c, at + 0.09, f, [0.1, 0.035][i]!, [0.16, 0.1][i]!, 0));
    } else if (sound === 'garden-raise') {
      // C5 then F5, each with a quiet octave: a small step up, never a fanfare.
      bell(c, at, hz(3), 0.06, 0.4, 0.2);
      bell(c, at + 0.1, hz(8), 0.07, 0.7, 0.2);
    } else if (sound === 'garden-look') {
      // A4, C♯5 and E5 opening out, then A5 left to ring softly over them.
      [hz(0), hz(4), hz(7)].forEach((f, i) => bell(c, at + i * 0.09, f, 0.055, 0.5, 0.2));
      bell(c, at + 0.27, hz(12), 0.07, 1.1, 0.25);
    } else if (sound === 'garden-tile') {
      // Stone on soil: a muffled knock and a breath of grit, quieter than a seed going in.
      hush(c, at, 0.04, 0.012, 'lowpass', 1400);
      bell(c, at, 310, 0.05, 0.09, 0);
    } else if (sound === 'garden-lift') {
      drop(c, at, 260, 0.03, { rise: 1.5, glide: 0.05, tail: 0.12 });
      hush(c, at, 0.05, 0.008, 'bandpass', 1800, { q: 1 });
    } else if (sound === 'garden-rain') {
      hush(c, at, 1.6, 0.018, 'bandpass', 3000, { rise: 0.3, q: 0.5 });
      for (const [when, freq, level] of RAIN_PATTER) drop(c, at + when, freq, level, { rise: 1.5 });
    } else if (sound === 'garden-visitor') {
      // E6, then G♯6 a little after, short and soft.
      bell(c, at, hz(19), 0.035, 0.22, 0.1);
      bell(c, at + 0.12, hz(23), 0.04, 0.35, 0.1);
    } else {
      [hz(3), hz(7), hz(10)].forEach((f, i) => bell(c, at + i * 0.09, f, 0.09, 0.55));
      bell(c, at + 0.27, hz(15), 0.12, 1.4);
    }
  } catch {
    // A browser that will not make a sound leaves a quiet lesson, not a broken one.
  }
}

/** The water's droplets: when, at what pitch, how loud (as the generator's). */
const WATER_DROPS: readonly (readonly [number, number, number])[] = [
  [0.04, 1180, 0.05],
  [0.16, 930, 0.042],
  [0.25, 1320, 0.036],
  [0.37, 1050, 0.045],
  [0.5, 1240, 0.03],
  [0.61, 880, 0.038],
  [0.74, 1400, 0.026],
  [0.86, 990, 0.03],
  [1.0, 1150, 0.02],
];

/** Rain on the leaves, lighter than watering: when, at what pitch, how loud. */
const RAIN_PATTER: readonly (readonly [number, number, number])[] = [
  [0.1, 1250, 0.022],
  [0.24, 980, 0.018],
  [0.37, 1420, 0.016],
  [0.52, 1100, 0.02],
  [0.68, 1330, 0.015],
  [0.83, 940, 0.018],
  [1.0, 1200, 0.014],
  [1.18, 1050, 0.012],
  [1.36, 1380, 0.01],
];

/** Leaves brushing past each other: when, for how long, how loud. */
const LEAVES: readonly (readonly [number, number, number])[] = [
  [0, 0.06, 0.012],
  [0.045, 0.07, 0.01],
  [0.1, 0.06, 0.008],
  [0.16, 0.08, 0.006],
  [0.24, 0.07, 0.004],
];

/** A message's sound, apart from the lesson's chimes and their switch (`messageSoundsOn`). */
export function playMessageSound(sound: MessageSound): void {
  if (!messageSoundsOn() || !allowed(sound, sound)) return;
  try {
    const c = context();
    if (!c) return;
    const at = c.currentTime + 0.02;
    if (sound === 'message-sent') {
      drop(c, at, 520, 0.05, { rise: 1.9, glide: 0.035, tail: 0.18 });
      drop(c, at, 1040, 0.008, { rise: 1.9, glide: 0.035, tail: 0.1 });
    } else {
      // B5, then E6 a little after: short and round.
      bell(c, at, hz(14), 0.045, 0.25, 0.15);
      bell(c, at + 0.095, hz(19), 0.05, 0.4, 0.15);
    }
  } catch {
    // A browser that will not make a sound leaves a quiet conversation, not a broken one.
  }
}

/** Hears every sound that would play, chimes and message sounds, after the rules above; for tests. */
export function onLessonSound(listener: (sound: string) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Forgets the last sounds' times, for tests. */
export function resetLessonSounds(): void {
  last = 0;
  lastOf.clear();
}
