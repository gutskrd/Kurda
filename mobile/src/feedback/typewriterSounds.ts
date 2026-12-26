import { AppState } from 'react-native';
import KEY_1 from '../../assets/sounds/typewriter-key-1.m4a';
import KEY_2 from '../../assets/sounds/typewriter-key-2.m4a';
import KEY_3 from '../../assets/sounds/typewriter-key-3.m4a';
import KEY_4 from '../../assets/sounds/typewriter-key-4.m4a';
import KEY_5 from '../../assets/sounds/typewriter-key-5.m4a';
import KEY_6 from '../../assets/sounds/typewriter-key-6.m4a';
import KEY_7 from '../../assets/sounds/typewriter-key-7.m4a';
import KEY_8 from '../../assets/sounds/typewriter-key-8.m4a';
import KEY_9 from '../../assets/sounds/typewriter-key-9.m4a';
import KEY_10 from '../../assets/sounds/typewriter-key-10.m4a';
import SPACE_1 from '../../assets/sounds/typewriter-space-1.m4a';
import SPACE_2 from '../../assets/sounds/typewriter-space-2.m4a';
import SPACE_3 from '../../assets/sounds/typewriter-space-3.m4a';
import BACK from '../../assets/sounds/typewriter-back.m4a';
import RETURN from '../../assets/sounds/typewriter-return.m4a';
import { playerMaker, type CreatePlayer, type Player } from './sounds';
import { loadSoundPref, soundsOn } from './soundPref';

/**
 * A typewriter's keys, heard while writing in its face (writing/typewriterFeel.ts): the one deliberate exception to
 * the rule that typing makes no sound (sounds.ts). They are recordings of real machines (scripts/typewriter): a letter
 * is one of ten strikes at a slightly different loudness, so a run never repeats itself; the space bar has three of its
 * own, a deletion is a light key, and a new line rings the bell and runs the carriage back. Like the chimes, the keys
 * keep to Settings → Sounds and are silent while backgrounded, on the web and in tests.
 */
export type KeySound = 'strike' | 'space' | 'back' | 'return';

const FILES = {
  'key-1': KEY_1,
  'key-2': KEY_2,
  'key-3': KEY_3,
  'key-4': KEY_4,
  'key-5': KEY_5,
  'key-6': KEY_6,
  'key-7': KEY_7,
  'key-8': KEY_8,
  'key-9': KEY_9,
  'key-10': KEY_10,
  'space-1': SPACE_1,
  'space-2': SPACE_2,
  'space-3': SPACE_3,
  back: BACK,
  return: RETURN,
};
export type KeyFile = keyof typeof FILES;

const named = (start: string): readonly KeyFile[] => (Object.keys(FILES) as KeyFile[]).filter((file) => file.startsWith(start));
const STRIKES = named('key-');
const SPACES = named('space-');
/** How many of the last keys heard are not played again yet. */
const REMEMBERED = 4;

/**
 * Players kept for a sound. A strike or a space comes round again only after others, by when it has died away, so one
 * is enough; deletions follow each other faster than that, and take turns.
 */
const playersFor = (file: KeyFile): number => (file === 'back' ? 2 : 1);

/** Keys closer than this are one: a held key repeating faster than any hand, or one change reported twice. */
const MIN_GAP_MS = 25;

/** Which file a key plays: for a letter or a space, any of its own but those just heard (`recent`, the last one last). */
export function keyFile(sound: KeySound, recent: readonly KeyFile[], random: () => number = Math.random): KeyFile {
  if (sound === 'back' || sound === 'return') return sound;
  const all = sound === 'strike' ? STRIKES : SPACES;
  const heard = recent.filter((file) => all.includes(file)).slice(-Math.min(REMEMBERED, all.length - 1));
  const others = all.filter((file) => !heard.includes(file));
  return others[Math.min(others.length - 1, Math.floor(random() * others.length))] ?? (all[0] as KeyFile);
}

/** How loud a key plays: `loudness`, or up to a fifth softer, as no two real strikes land alike. */
export function keyVolume(loudness: number, random: () => number = Math.random): number {
  return Math.max(0, Math.min(1, loudness * (0.8 + 0.2 * random())));
}

/** Every sound's players, made at once with `make`; the function hands out the next of a sound's players in turn. */
export function keyPlayers(make: CreatePlayer): (file: KeyFile) => Player {
  const files = Object.keys(FILES) as KeyFile[];
  const pools = new Map(files.map((file) => [file, Array.from({ length: playersFor(file) }, () => make(FILES[file]))]));
  const turns = new Map<KeyFile, number>();
  return (file) => {
    const pool = pools.get(file) ?? [];
    const turn = turns.get(file) ?? 0;
    turns.set(file, (turn + 1) % pool.length);
    return pool[turn] as Player;
  };
}

let maker: CreatePlayer | null | undefined;
let warmed = false;
let players: ((file: KeyFile) => Player) | null = null;
let recent: readonly KeyFile[] = [];
let last = Number.NEGATIVE_INFINITY;
const listeners = new Set<(heard: { file: KeyFile; volume: number }) => void>();

/**
 * Makes the keys' players, once, when a desk first opens in the typewriter's face, so the first key keeps time with
 * the finger and an app that never writes in that face never holds them.
 */
export function warmTypewriter(): void {
  void loadSoundPref().catch(() => undefined);
  if (warmed) return;
  warmed = true;
  const make = maker === undefined ? playerMaker() : maker;
  if (!make) return;
  try {
    players = keyPlayers(make);
  } catch {
    // The keys stay silent rather than get in the way of the writing.
  }
}

/** Plays a key at `loudness` (lighter for a line typing itself out), if it may be heard now. */
export function playKey(sound: KeySound, loudness = 1): void {
  if (!soundsOn() || AppState.currentState !== 'active') return;
  const now = Date.now();
  // A return is never lost to the gap: it ends a line, and the bell says so.
  if (sound !== 'return' && now - last < MIN_GAP_MS) return;
  last = now;
  const file = keyFile(sound, recent);
  recent = [...recent.slice(-7), file];
  const volume = keyVolume(loudness);
  for (const l of listeners) l({ file, volume });
  warmTypewriter();
  if (!players) return;
  try {
    const player = players(file);
    player.volume = volume;
    void player.seekTo(0).catch(() => undefined);
    player.play();
  } catch {
    // A key that cannot sound is not worth interrupting the writing for.
  }
}

/** Told of every key that would sound (after the rules above), with its file and volume; for tests only. */
export function onKeySound(listener: (heard: { file: KeyFile; volume: number }) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** For tests: forget the keys' players, pacing and last sounds, and make players with `make` (null: none at all). */
export function resetKeySounds(make?: CreatePlayer | null): void {
  maker = make;
  warmed = false;
  players = null;
  recent = [];
  last = Number.NEGATIVE_INFINITY;
}
