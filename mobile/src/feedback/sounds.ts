import { AppState, Platform } from 'react-native';
import CORRECT_1 from '../../assets/sounds/correct-1.m4a';
import CORRECT_2 from '../../assets/sounds/correct-2.m4a';
import CORRECT_3 from '../../assets/sounds/correct-3.m4a';
import CORRECT_4 from '../../assets/sounds/correct-4.m4a';
import WRONG from '../../assets/sounds/wrong.m4a';
import COMPLETE from '../../assets/sounds/complete.m4a';
import REWARD from '../../assets/sounds/reward.m4a';
import POTION from '../../assets/sounds/potion.m4a';
import RUN from '../../assets/sounds/run.m4a';
import ROUND from '../../assets/sounds/round.m4a';
import TREE_WATER from '../../assets/sounds/tree-water.m4a';
import PAINT from '../../assets/sounds/paint.m4a';
import TREE_GROW from '../../assets/sounds/tree-grow.m4a';
import TREE_PLANT from '../../assets/sounds/tree-plant.m4a';
import TREE_TOUCH from '../../assets/sounds/tree-touch.m4a';
import TREE_REFUSE from '../../assets/sounds/tree-refuse.m4a';
import GARDEN_PICK_1 from '../../assets/sounds/garden-pick-1.m4a';
import GARDEN_PICK_2 from '../../assets/sounds/garden-pick-2.m4a';
import GARDEN_PICK_3 from '../../assets/sounds/garden-pick-3.m4a';
import GARDEN_PICK_4 from '../../assets/sounds/garden-pick-4.m4a';
import GARDEN_PICK_5 from '../../assets/sounds/garden-pick-5.m4a';
import GARDEN_LOOK from '../../assets/sounds/garden-look.m4a';
import GARDEN_LAY from '../../assets/sounds/garden-lay.m4a';
import GARDEN_LIFT from '../../assets/sounds/garden-lift.m4a';
import GARDEN_RAIN from '../../assets/sounds/garden-rain.m4a';
import GARDEN_VISITOR from '../../assets/sounds/garden-visitor.m4a';
import GARDEN_OVEN from '../../assets/sounds/garden-oven.m4a';
import GARDEN_MILL from '../../assets/sounds/garden-mill.m4a';
import LETTER_SEAL from '../../assets/sounds/letter-seal.m4a';
import LETTER_AWAY from '../../assets/sounds/letter-away.m4a';
import LETTER_HERE from '../../assets/sounds/letter-here.m4a';
import POST_AWAY from '../../assets/sounds/post-away.m4a';
import GIFT_AWAY from '../../assets/sounds/gift-away.m4a';
import BOUGHT from '../../assets/sounds/bought.m4a';
import MESSAGE_SENT from '../../assets/sounds/message-sent.m4a';
import MESSAGE_RECEIVED from '../../assets/sounds/message-received.m4a';
import { loadMessageSoundPref, loadSoundPref, messageSoundsOn, soundsOn } from './soundPref';
import { PLAYER } from '../recording/audioSession';
import { pooled } from './pooled';

/**
 * The app's sounds by meaning, the audio half of haptics.ts. A lesson's chimes are the website's soft bells, note for note
 * (web/src/lib/sounds.ts); the rest are recordings of real things: a long-necked lute, wood, and what the eye sees.
 *
 *   correct           a right answer: two bright notes, climbing a step with each answer in a run (`step` 0–3)
 *   wrong             a miss: two low, muffled notes, quieter than a right answer; never a buzzer
 *   run               five, ten, fifteen… right in a row: three bright notes rising
 *   complete          a lesson finished: four notes rising to the octave, the last left to ring
 *   round             a game or a practice round over, won or not: three notes coming home
 *   reward            something earned (a goal met, a streak kept, a badge, a gift opened): three quick high notes
 *   potion            a potion drunk, the lesson's hearts filled again: three notes rising
 *   paint             paint poured into a colouring picture: a short, soft pour, since it comes with every part
 *   tree-water        the tree watered
 *   tree-grow         the tree grown a stage: five notes climbing over a breath of leaves
 *   tree-plant        a tree planted or a kind bought: a spade's worth of soil
 *   tree-touch        the tree touched: leaves brushing, the quietest sound of all
 *   tree-refuse       a garden thing refused a square something else stands on: two soft taps on wood
 *   garden-pick       one garden thing picked: its stalk, and a note higher with each picked soon after (`step` 0–4)
 *   garden-look       a garden thing given a finer look: three notes climbing to the octave
 *   garden-lay        a tile laid on a path: a small stone set down
 *   garden-lift       a tile taken up: the stone, and a little grit falling
 *   garden-rain       the rain that greets a learner back after a week away
 *   garden-visitor    an animal come to visit the garden: a great tit calling from the hedge
 *   garden-oven       the clay oven lit: a match, and the fire catching
 *   garden-mill       the mill set to work: water over the wheel, and its wood knocking
 *   letter-seal       a letter folded and sealed
 *   letter-away       a letter's pigeon taking off with it, and `letter-here` one coming down
 *   post-away         a post on its way: a sheet let go into the air
 *   gift-away         a gift handed over: its paper, and one string
 *   bought            something bought in the shop: one coin set down
 *   message-sent      a message the server took: one short knock on wood
 *   message-received  someone else's message arriving in the open conversation: two
 *
 * Nothing else makes a sound: no taps, no arrivals anywhere but the open conversation, nothing that happens by itself,
 * and nothing again when an old result is opened. Typing in the typewriter's face is heard as a typewriter's keys
 * (typewriterSounds.ts). Silent while backgrounded, when Settings → Sounds is off, and on the web and in tests; the
 * message sounds also need Settings → Message sounds. Outside a lesson the phone's silent switch silences them all
 * (recording/audioSession.ts). Never two chimes within 90 ms, so a doubled celebration is heard once; a touch of the
 * tree, a tile and the message sounds keep their own pace (`OWN_PACE`), so they never swallow a chime. The files are
 * made by scripts/generate-sounds.mjs.
 */
export type SoundEvent =
  | 'correct'
  | 'wrong'
  | 'complete'
  | 'reward'
  | 'potion'
  | 'run'
  | 'round'
  | 'paint'
  | 'tree-water'
  | 'tree-grow'
  | 'tree-plant'
  | 'tree-touch'
  | 'tree-refuse'
  | 'garden-pick'
  | 'garden-look'
  | 'garden-lay'
  | 'garden-lift'
  | 'garden-rain'
  | 'garden-visitor'
  | 'garden-oven'
  | 'garden-mill'
  | 'letter-seal'
  | 'letter-away'
  | 'letter-here'
  | 'post-away'
  | 'gift-away'
  | 'bought'
  | 'message-sent'
  | 'message-received';

const FILES = {
  'correct-1': CORRECT_1,
  'correct-2': CORRECT_2,
  'correct-3': CORRECT_3,
  'correct-4': CORRECT_4,
  wrong: WRONG,
  complete: COMPLETE,
  reward: REWARD,
  potion: POTION,
  run: RUN,
  round: ROUND,
  paint: PAINT,
  'tree-water': TREE_WATER,
  'tree-grow': TREE_GROW,
  'tree-plant': TREE_PLANT,
  'tree-touch': TREE_TOUCH,
  'tree-refuse': TREE_REFUSE,
  'garden-pick-1': GARDEN_PICK_1,
  'garden-pick-2': GARDEN_PICK_2,
  'garden-pick-3': GARDEN_PICK_3,
  'garden-pick-4': GARDEN_PICK_4,
  'garden-pick-5': GARDEN_PICK_5,
  'garden-look': GARDEN_LOOK,
  'garden-lay': GARDEN_LAY,
  'garden-lift': GARDEN_LIFT,
  'garden-rain': GARDEN_RAIN,
  'garden-visitor': GARDEN_VISITOR,
  'garden-oven': GARDEN_OVEN,
  'garden-mill': GARDEN_MILL,
  'letter-seal': LETTER_SEAL,
  'letter-away': LETTER_AWAY,
  'letter-here': LETTER_HERE,
  'post-away': POST_AWAY,
  'gift-away': GIFT_AWAY,
  bought: BOUGHT,
  'message-sent': MESSAGE_SENT,
  'message-received': MESSAGE_RECEIVED,
};
type SoundFile = keyof typeof FILES;

/** Which file an event plays: a right answer, or a pick, by how far into a run it is. */
export function soundFile(event: SoundEvent, step = 0): SoundFile {
  if (event === 'correct') return `correct-${Math.min(4, Math.max(1, step + 1))}` as SoundFile;
  if (event === 'garden-pick') return `garden-pick-${Math.min(5, Math.max(1, step + 1))}` as SoundFile;
  return event;
}

/**
 * Sounds paced apart from the chimes, in milliseconds: poking the tree again and again rustles at most this often, a
 * path drawn square by square is heard a stone at a time without drowning everything else, and a busy conversation is
 * heard once a second rather than with every message.
 */
const OWN_PACE: Partial<Record<SoundEvent, number>> = {
  'tree-touch': 700,
  'garden-pick': 60,
  'garden-lay': 110,
  'garden-lift': 110,
  'message-sent': 90,
  'message-received': 1000,
};
const MESSAGE_SOUNDS: ReadonlySet<SoundEvent> = new Set<SoundEvent>(['message-sent', 'message-received']);

export interface Player {
  seekTo(seconds: number): Promise<void>;
  play(): void;
  volume: number;
}
export type CreatePlayer = (source: number) => Player;

let create: CreatePlayer | null | undefined;
/** What makes a player for a bundled sound, on a phone only: none on the web or in tests, where nothing is heard. */
export function playerMaker(): CreatePlayer | null {
  if (create !== undefined) return create;
  create = null;
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return create;
  try {
    // Required rather than imported: the web bundle and tests must never evaluate a native module.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const audio = require('expo-audio') as { createAudioPlayer: (source: number, how: typeof PLAYER) => Player };
    create = (source) => pooled(source) ?? audio.createAudioPlayer(source, PLAYER);
  } catch {
    create = null;
  }
  return create;
}

/** One player per sound, created ahead (`warmSounds`) or on first use and kept, so a chime never waits to load. */
const players = new Map<SoundFile, Player>();
let last = 0;
const lastOf = new Map<SoundEvent, number>();
let started = false;
const listeners = new Set<(file: SoundFile) => void>();

function playerFor(file: SoundFile, make: CreatePlayer): Player {
  let player = players.get(file);
  if (!player) {
    player = make(FILES[file]);
    players.set(file, player);
  }
  return player;
}

/** What a page is heard with: the answers of a lesson or a game, an open conversation, or the garden. */
export type SoundPlace = 'answers' | 'chat' | 'garden';
const HEARD_IN: Record<SoundPlace, readonly SoundFile[]> = {
  answers: ['correct-1', 'wrong', 'correct-2', 'correct-3', 'correct-4', 'run', 'round', 'complete', 'reward'],
  chat: ['message-sent', 'message-received'],
  garden: (Object.keys(FILES) as SoundFile[]).filter((file) => /^(tree|garden)-/.test(file)),
};
/** How long a page has to slide in before its first player is made, and how long it is left alone between two, in ms. */
const WARM_AFTER = 700;
const WARM_APART = 80;

/**
 * Creates the players of the place a page belongs to (soundsAhead.ts), so its chimes keep time with the touch and the
 * buzz they answer. Making one takes the phone a moment and it stays in memory, so none is made while the app opens, they
 * come one by one, and nobody carries sounds of places they never visit. Returns what stops it.
 */
export function warmSounds(place: SoundPlace, make: CreatePlayer | null = playerMaker()): () => void {
  const files = HEARD_IN[place].filter((file) => !players.has(file));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const next = (): void => {
    const file = files.shift();
    if (!file || !make || !soundsOn() || (place === 'chat' && !messageSoundsOn())) return;
    try {
      playerFor(file, make);
    } catch {
      // The chimes load on first use instead.
      return;
    }
    timer = setTimeout(next, WARM_APART);
  };
  if (make && files.length > 0) timer = setTimeout(next, WARM_AFTER);
  return () => clearTimeout(timer);
}

export function playSound(event: SoundEvent, step = 0): void {
  if (!started) {
    started = true;
    void loadSoundPref();
    void loadMessageSoundPref();
  }
  if (!soundsOn() || AppState.currentState !== 'active') return;
  if (MESSAGE_SOUNDS.has(event) && !messageSoundsOn()) return;
  const now = Date.now();
  const pace = OWN_PACE[event];
  if (pace !== undefined) {
    if (now - (lastOf.get(event) ?? 0) < pace) return;
    lastOf.set(event, now);
  } else {
    if (now - last < 90) return;
    last = now;
  }
  const file = soundFile(event, step);
  for (const l of listeners) l(file);
  const make = playerMaker();
  if (!make) return;
  try {
    const player = playerFor(file, make);
    void player.seekTo(0).catch(() => undefined);
    player.play();
  } catch {
    // A chime that cannot play is not worth interrupting anything for.
  }
}

/** Told of every sound that would play (after the rules above) — for tests, and nothing else. */
export function onSound(listener: (file: SoundFile) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Forget the last sounds' times and every player, so a test's sounds are not paced against the one before. */
export function resetSounds(): void {
  players.clear();
  last = 0;
  lastOf.clear();
}
