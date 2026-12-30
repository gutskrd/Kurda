/**
 * The flight: a pigeon follows a river between the mountains and dives into the cloud that holds the answer. This runs the
 * frame loop, the flock, the clouds, and the round as the host deals and grades it; the world it flies through is drawn
 * by scene/scene.ts, or laid together from pictures by scene/still.ts, and the page around it is dom.ts.
 */
import {
  figureDigits,
  flightStars,
  numberFormat,
  type NumberWriter,
  readFlightSaved,
  type FlightConfig,
  type FlightFinish,
  type FlightHost,
  type FlightOutcome,
  type FlightQuestionShown,
  type FlightReply,
  type FlightSaved,
  type FlightTextKey,
  type FlightTrouble,
  type GameDifficulty,
} from '@kurda/shared';
import { DIFFICULTIES, ICONS, buildDom, fill, h, icon, showPanel, sunIcon } from './dom';
import { GOAL_TEXT, bestAfter, dayOf, doneToday, goalMet, goalsOf, type GoalId } from './goals';
import { TAU, W, clamp, clamp01, mix, penOf, sheet, shuffle, smooth } from './paint';
import { birdKind, newPose, plumageOf, type Pose, type Tones } from './pigeon';
import { type PictureName } from './scene/pictures';
import { ROW } from './scene/places';
import { OPENING, makeScene, type Look, type Scene, type SceneCloud, type SceneState } from './scene/scene';
import { makeStill } from './scene/still';
import CLOUDS_PICTURE from './pictures/clouds.webp';
import DETAIL_PICTURE from './pictures/detail.webp';
import LAND_PICTURE from './pictures/land.webp';
import RANGES_PICTURE from './pictures/ranges.webp';
import TREES_PICTURE from './pictures/trees.webp';
import { FlightSound, WIND_FLYING } from './sound';

type Mode = 'loading' | 'intro' | 'play' | 'result';
type MoveKind = 'roll' | 'double' | 'loop' | 'corkscrew';
type HintKind = '' | 'golden' | 'right' | 'miss';

interface Move {
  kind: MoveKind;
  dir: number;
  t: number;
}

/** A question in the order it is flown; a missed one is flown again later as a second entry. */
interface Entry {
  /** its place in the round as the host dealt it, which is how the host is told about a try */
  index: number;
  q: FlightQuestionShown;
  /** the option shown in each cloud, in reading order */
  choices: number[];
  again: boolean;
  result: boolean | null;
  /** the right option, once the host has said */
  right: number | null;
}

/** One cloud of a row and the real button laid over it, with the word on it. */
interface Spot extends SceneCloud {
  option: number;
  text: string;
  /** its size apart from what the moment does to it */
  full: number;
  aim: number;
  pulse: number;
  button: HTMLButtonElement;
  name: HTMLSpanElement;
  place: string;
  seen: string;
}

interface Row {
  entry: Entry;
  /** after a miss, the right cloud, which is read where it stands and then flown through, and for how long it has been shown */
  lesson: Spot | null;
  shown: number;
  picked: boolean;
  judged: boolean;
  choice: Spot | null;
  aimed: Spot | null;
  clouds: Spot[];
  outcome: FlightOutcome | null;
  pickedAt: number;
  judgedAt: number;
  leaving: boolean;
  ready: boolean;
  focusWanted: boolean;
}

interface Flier {
  o: Pose;
  move: Move | null;
  sway: number;
  surge: number;
  lift: number;
  burst: number;
}

interface Bird extends Flier {
  /** its lane, in the page's units, and the one it is steering for */
  x: number;
  tx: number;
  /** the cloud it flies to: how much of the way there is behind it, from 0 to 1, and then the seconds since it came to it (below 0 before that) */
  sought: Spot | null;
  way: number;
  since: number;
  /** thrown back by it, rather than gone through */
  thrown: boolean;
  /** how far out it is, from its own place (0) to the cloud's middle (1) and on, and how much it is turned that way */
  out: number;
  turn: number;
  dash: number;
  wobble: number;
  queued: { kind: MoveKind; dir: number } | null;
  idleAt: number;
  taps: number;
  tapAt: number;
  dir: number;
}

interface Friend extends Flier {
  slot: number;
  /** where it is beside the pigeon: to its right, up, and behind it */
  at: [number, number, number];
  plume: Tones;
  state: 'join' | 'fly' | 'leave';
  off: number;
  pending: { kind: MoveKind; dir: number; at: number } | null;
}

interface Floater {
  x: number;
  y: number;
  t: number;
  value: number;
}

/** Friends take these places ahead of the pigeon, where the page is wide enough to hold them whole: to its right, up, and behind it. */
const SLOTS: ReadonlyArray<readonly [number, number, number]> = [
  [-1.16, 0.2, -3.6],
  [1.26, 0.42, -4.5],
  [-2.1, 0.8, -8.2],
  [2.25, 1.0, -9.4],
];
/** Each trick's length in seconds and how many times it turns the bird over. */
const MOVES: Readonly<Record<MoveKind, readonly [number, number]>> = { roll: [0.62, 1], double: [0.95, 2], loop: [1.05, 0], corkscrew: [0.3, 1] };
const PRAISE: Readonly<Partial<Record<number, FlightTextKey>>> = { 2: 'praise2', 3: 'praise3', 5: 'praise5', 8: 'praise8', 12: 'praise12' };
/** What the land is laid with, all made by scripts/generate-flight-land.mjs. */
const PICTURES: ReadonlyArray<readonly [PictureName, string]> = [['land', LAND_PICTURE], ['ranges', RANGES_PICTURE], ['detail', DETAIL_PICTURE], ['trees', TREES_PICTURE], ['clouds', CLOUDS_PICTURE]];
/** The ways the flight can be drawn, the finest first: a phone that cannot keep up takes the next. `halves` draws every other picture, evenly. */
const LOOKS: ReadonlyArray<Look & { dots: number; halves?: boolean }> = [
  { dots: 1.75, film: true, rich: 1, words: true },
  { dots: 1.4, film: true, rich: 1, words: true },
  { dots: 1.25, film: false, rich: 0.8, words: true },
  { dots: 1, film: false, rich: 0.5 },
  { dots: 0.75, film: false, rich: 0, halves: true },
  { dots: 1.5, film: false, rich: 0, words: true },
];
/** The last of them needs no drawing in the round: it is laid together from pictures. */
const STILL = LOOKS.length - 1;
/** A picture that takes longer than this is late, in seconds; between this and the next, only if the pictures come unevenly. */
const LATE = 0.04;
const SMOOTH = 0.021;
/** How long the pictures are timed before they are judged, in seconds. */
const TIMED = 0.9;
/** Where the look a phone could keep up with is remembered, and for how long, in days, before a finer one is tried again. */
const LOOK_KEY = 'kevok.look';
const LOOK_DAYS = 7;
/** The look now tried for the first time in a page. Still there when the next page opens, it was more than the phone could bear. */
const TRIED_KEY = 'kevok.tried';
/** When the first word is called, in seconds from the flight's opening. */
const OPENING_CUE = 2.3;
/** How long the flight waits for the land before it sets off over plain ground, in milliseconds. */
const LAND_WAIT_MS = 4000;
/** How long the pigeon takes to a cloud, in seconds, and where on its way there it waits for the host's word on a try, shuts its wings, and is first heard to rush. */
const FLIGHT = 0.8;
const HOLD = 0.6;
const DIVE = 0.66;
const RUSHES = 0.84;
/** How long after a cloud the next question comes, in seconds. */
const NEXT = 0.86;
/** How long nobody touches the flight before it is drawn half as often, in seconds: a phone laid down, or somebody thinking. */
const QUIET = 12;
/** In the first question ever asked here a hand shows how it is played: when it comes, and how long it stays at each cloud, in seconds. */
const HAND_AFTER = 0.8;
const HAND_STEP = 1.5;
/** How long the right cloud is shown after a miss before the pigeon flies through it, in seconds. */
const LESSON = 1.5;
/** The app's green, thrown with the flock's feathers when a flight ends in a right answer. */
const GREEN = '#32d46b';
const easeInOut = (u: number): number => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);
/** How far out the pigeon is after so much of its way: it draws back a little, and then shoots off, faster and faster. */
const outOn = (way: number): number => 0.12 * way + 0.88 * way ** 3 - 0.08 * Math.sin(Math.PI * clamp01(way / 0.36));
/** How far out it still is so many seconds after it: carried on behind the cloud until the eye has caught up with it, or thrown back past its own place. */
const outAfter = (s: number, thrown: boolean): number => {
  const back = clamp01(s / 0.75) - 1;
  return thrown ? -2.4 * back ** 3 - 1.4 * back ** 2 : (1 + 0.32 * Math.sin(clamp01(s / 0.26) * (Math.PI / 2))) * (1 - smooth(clamp01((s - 0.2) / 0.8)));
};
/** How far the eye has come through the hole the pigeon left, after so many seconds. */
const passedAfter = (s: number): number => clamp01((s - 0.08) / 0.8) ** 1.6;

/** The look this phone kept up with last time, or a guess from what it is made of. */
function firstLook(): number {
  try {
    const tried = localStorage.getItem(TRIED_KEY);
    if (tried !== null) {
      const look = Math.min(STILL, Number(tried) + 2);
      tryLook(null);
      keepLook(look);
      return look;
    }
    const [kept, at] = (localStorage.getItem(LOOK_KEY) ?? '').split('|').map(Number);
    if (kept && at && kept <= STILL) return Date.now() - at > LOOK_DAYS * 86_400_000 ? kept - 1 : kept;
  } catch {
    // nothing is kept here: it is found out anew each time
  }
  const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
  return memory <= 2 ? 3 : memory <= 4 || (navigator.hardwareConcurrency || 8) <= 4 ? 1 : 0;
}
function tryLook(look: number | null): void {
  try {
    if (look === null) localStorage.removeItem(TRIED_KEY);
    else localStorage.setItem(TRIED_KEY, String(look));
  } catch {
    // as above
  }
}
function keepLook(look: number): void {
  try {
    localStorage.setItem(LOOK_KEY, `${look}|${Date.now()}`);
  } catch {
    // as above
  }
}

/** The birds that join the flight are the kinds found in the wild, so that yours is the one that stands out. */
const WILD = ['grey', 'brown', 'white'];

/** Moves the wings on, and tells whether a stroke down began. */
function flap(o: Pose, dt: number, want: boolean, rate: number): boolean {
  const strokes = Math.floor(o.phase / TAU - 0.31);
  if (want) {
    o.phase += rate * dt;
    o.glide = Math.max(0, o.glide - dt * 6);
  } else {
    // a few strokes, then the wings come to rest flat at the top of the beat and the bird glides
    const rest = Math.PI + Math.ceil((o.phase - Math.PI) / TAU - 1e-6) * TAU;
    o.phase += Math.min(rest - o.phase, rate * dt);
    if (rest - o.phase < 1e-3) o.glide = Math.min(1, o.glide + dt * 2.5);
  }
  return Math.floor(o.phase / TAU - 0.31) > strokes;
}

function runMove(f: Flier, dt: number): void {
  f.o.roll = 0;
  f.o.pitch = 0;
  f.sway = 0;
  f.surge = 0;
  f.lift = 0;
  const m = f.move;
  if (!m) return;
  const [dur, turns] = MOVES[m.kind];
  m.t += dt;
  const u = Math.min(1, m.t / dur);
  const e = m.kind === 'corkscrew' ? u : easeInOut(u);
  // a loop climbs toward the eye, goes over the top and comes round; a roll turns over along a slight corkscrew
  if (m.kind === 'loop') {
    f.o.pitch = e * TAU;
    f.lift = Math.sin(u * Math.PI) * 0.3;
    f.surge = -Math.sin(e * TAU) * 26;
  } else {
    f.o.roll = m.dir * e * TAU * turns;
    f.sway = m.kind === 'corkscrew' ? 0 : Math.sin(u * Math.PI) * m.dir * 16;
    f.lift = Math.sin(u * Math.PI) * 0.07;
  }
  if (u >= 1) f.move = null;
}

let mounts = 0;

export function runFlight(root: HTMLElement, config: FlightConfig, host: FlightHost): { destroy(): void } {
  const t = config.texts;
  const reduce = config.reduceMotion;
  const dom = buildDom(root, config, `kv${++mounts}`);
  const life = new AbortController();
  const signal = life.signal;
  let dead = false;

  let saved: FlightSaved = readFlightSaved(config.saved);
  const sound = new FlightSound(saved.muted);
  const plume = plumageOf(birdKind(config.bird));
  const own = birdKind(config.bird);
  const friendsKinds = WILD.filter((k) => k !== own);

  let numbers: NumberWriter | null = null;
  try {
    numbers = numberFormat(config.locale);
  } catch {
    numbers = null;
  }
  const num = (n: number): string => (numbers ? numbers.format(n) : String(n));
  const figure = figureDigits(config.locale);
  const family = (getComputedStyle(dom.wrap).getPropertyValue('--font-sans') || '').trim() || 'system-ui, sans-serif';

  // timers belong to the mount, and those of one flight are dropped once another begins
  const timers = new Set<number>();
  const later = (fn: () => void, ms: number): number => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (!dead) fn();
    }, ms);
    timers.add(id);
    return id;
  };
  const cancel = (id: number): void => {
    window.clearTimeout(id);
    timers.delete(id);
  };
  let flightNo = 0;
  const flightLater = (fn: () => void, ms: number): number => {
    const no = flightNo;
    return later(() => {
      if (no === flightNo) fn();
    }, ms);
  };

  // ── canvases: the flight, and the layer over the panels
  let H = 780;
  let BIRD_Y = 562;
  let WAIT_Y = 289;
  let S = 2;
  /** Which of the looks it is drawn in. */
  let look = firstLook();
  let cssW = W;
  let cssH = H;
  const fxPen = penOf(dom.fx);
  const measure = sheet(8, 8).pen;
  /** The world, once it is built: drawn in the round, or laid together from pictures. */
  let scene: Scene | null = null;

  // ── state
  let mode: Mode = 'loading';
  let difficulty: GameDifficulty | null = DIFFICULTIES.find((d) => config.difficulties.includes(d)) ?? null;
  let order: Entry[] = [];
  let qi = -1;
  let rows: Row[] = [];
  let row: Row | null = null;
  let score = 0;
  let combo = 0;
  let bestCombo = 0;
  let maxFlock = 0;
  let stats = { golden: 0, loops: 0, misses: 0 };
  let clock = 0;
  let hitStop = 0;
  let dusk = 0.1;
  let helpShown = false;
  let shake = 0;
  let tailwind = 0;
  let finale = false;
  let slowmo = 0;
  let praise: { text: string; t: number } | null = null;
  let floaters: Floater[] = [];
  let count: { to: number; t: number } | null = null;
  let starIds: number[] = [];
  let lastInput: 'key' | 'pointer' = 'pointer';
  /** When the flight was last touched, or a question could first be answered. */
  let touchedAt = 0;
  const touched = (how: 'key' | 'pointer'): void => {
    lastInput = how;
    touchedAt = clock;
  };
  /** Nothing was ever flown here, and nothing chosen yet. */
  let first = config.saved.best.score === 0;
  let starting = false;
  let troubleKind: FlightTrouble | null = null;
  let troubleRetry: (() => void) | null = null;
  /** The flight's opening: seconds since it began, or below 0; and whether the first word has been called. */
  const opening = { t: -1, cued: false };

  const bird: Bird = {
    x: W / 2,
    tx: W / 2,
    sought: null,
    way: 0,
    since: -1,
    thrown: false,
    out: 0,
    turn: 0,
    dash: 0,
    wobble: 0,
    burst: 0,
    move: null,
    queued: null,
    idleAt: 4,
    sway: 0,
    surge: 0,
    lift: 0,
    o: newPose(),
    taps: 0,
    tapAt: -9,
    dir: 1,
  };
  let flock: Friend[] = [];

  // today's goals, as they stood when the page opened
  let today = dayOf(new Date());
  let goalIds: GoalId[] = goalsOf(today);
  let done = new Set<GoalId>(doneToday(saved, today));
  let fresh: GoalId[] = [];

  const save = (next: FlightSaved): void => {
    saved = next;
    host.save(saved);
  };

  // ── the page's words
  const bdi = (text: string, kurdish: boolean): HTMLElement =>
    h('bdi', { text, attrs: kurdish ? { lang: 'ku', dir: config.kurdishDir } : {} });
  const kurdish = (el: HTMLElement, yes: boolean): void => {
    if (yes) {
      el.lang = 'ku';
      el.dir = config.kurdishDir;
    } else {
      el.removeAttribute('lang');
      el.removeAttribute('dir');
    }
  };
  /** A text with its `{places}` filled by words or by elements, so a Kurdish word keeps its own language. */
  const sentence = (text: string, vars: Readonly<Record<string, string | Node>>): DocumentFragment => {
    const out = document.createDocumentFragment();
    let at = 0;
    for (const m of text.matchAll(/\{(\w+)\}/g)) {
      const v = vars[m[1] ?? ''];
      if (v === undefined) continue;
      const i = m.index ?? 0;
      out.append(text.slice(at, i), typeof v === 'string' ? v : v.cloneNode(true));
      at = i + m[0].length;
    }
    out.append(text.slice(at));
    return out;
  };
  const rightText = (e: Entry): string => (e.right === null ? '' : (e.q.options[e.right] ?? ''));
  /** The word and its meaning, as a sentence: "{word} means {meaning}", or the other way round for a word asked for. */
  const meaningLine = (e: Entry): DocumentFragment => {
    const prompt = bdi(e.q.prompt, e.q.promptKurdish);
    const answer = bdi(rightText(e), e.q.optionsKurdish);
    return e.q.ask === 'word'
      ? sentence(t.itIs, { meaning: prompt, word: answer, dialect: config.dialectName })
      : sentence(t.itMeans, { word: prompt, meaning: answer, dialect: config.dialectName });
  };
  const askLine = (e: Entry): string => {
    const key: FlightTextKey = e.q.ask === 'word' ? (e.again ? 'againWord' : 'askWord') : e.again ? 'againMeaning' : 'askMeaning';
    return fill(t[key], { dialect: config.dialectName });
  };
  const setHint = (kind: HintKind, ...parts: Array<Node | string>): void => {
    dom.hint.className = kind ? `kv-hint is-${kind}` : 'kv-hint';
    dom.hint.replaceChildren(...parts);
  };
  const srOnly = (text: string, kurdishText = false): HTMLElement => {
    const el = h('span', { class: 'kv-sr', text: `${text}. ` });
    if (kurdishText) kurdish(el, true);
    return el;
  };

  const hudShown = (on: boolean): void => {
    dom.hud.classList.toggle('is-away', !on);
    dom.hud.toggleAttribute('inert', !on);
    dom.sound.classList.toggle('is-on', on);
  };
  const focusSoon = (el: HTMLElement): void => {
    if (!dead) el.focus({ preventScroll: true });
  };

  function drawStones(): void {
    dom.stones.replaceChildren(
      ...order.map((e, i) => {
        const cls = e.result === true ? (e.again ? 'is-right' : 'is-first') : e.result === false ? 'is-missed' : i === qi ? 'is-here' : e.again ? 'is-again' : '';
        return h('li', { class: cls });
      }),
    );
    dom.stones.setAttribute('role', 'img');
    dom.stones.setAttribute('aria-label', fill(t.progress, { n: num(clamp(qi + 1, 1, Math.max(1, order.length))), total: num(order.length) }));
  }

  function drawGoals(list: HTMLUListElement): void {
    list.replaceChildren(
      ...goalIds.map((id) => {
        const text = t[GOAL_TEXT[id]];
        const met = done.has(id);
        const cls = [met ? 'is-done' : '', fresh.includes(id) ? 'is-new' : ''].filter(Boolean).join(' ');
        return h(
          'li',
          { class: cls },
          h('i', {}, icon(ICONS.check)),
          h('span', { text, attrs: met ? { 'aria-hidden': 'true' } : {} }),
          met ? h('span', { class: 'kv-sr', text: fill(t.goalMet, { goal: text }) }) : null,
        );
      }),
    );
  }

  /** A new day brings new goals, even to a page left open overnight. */
  function refreshDay(): void {
    const d = dayOf(new Date());
    if (d === today) return;
    today = d;
    goalIds = goalsOf(d);
    done = new Set(doneToday(saved, d));
  }

  function checkGoals(end = false): void {
    const s = { ...stats, bestCombo, maxFlock };
    const met = goalIds.filter((id) => !done.has(id) && goalMet(id, s, end));
    if (!met.length) return;
    for (const id of met) {
      done.add(id);
      fresh.push(id);
      if (!end) toast(fill(t.goalMet, { goal: t[GOAL_TEXT[id]] }));
    }
    save({ ...saved, goals: { day: today, done: [...done] } });
  }

  const toasts: string[] = [];
  let toasting = false;
  function toast(text: string): void {
    toasts.push(text);
    if (!toasting) nextToast();
  }
  function nextToast(): void {
    const text = toasts.shift();
    if (text === undefined) {
      toasting = false;
      return;
    }
    toasting = true;
    dom.help.classList.remove('is-on');
    dom.toastText.textContent = text;
    dom.toast.classList.add('is-on');
    sound.goal();
    host.haptic('goal');
    later(() => {
      dom.toast.classList.remove('is-on');
      later(nextToast, 380);
    }, 2300);
  }

  function drawSound(): void {
    const m = sound.isMuted;
    dom.soundPath.setAttribute('d', m ? ICONS.soundOff : ICONS.soundOn);
    dom.sound.setAttribute('aria-label', m ? t.soundOff : t.soundOn);
  }

  // ── the flow of a round: the first panel, the flight, the last panel, and what to do when the host cannot answer
  async function call<T>(send: () => Promise<FlightReply<T>>): Promise<FlightReply<T> | null> {
    let reply: FlightReply<T>;
    try {
      reply = await send();
    } catch {
      reply = { ok: false, trouble: 'offline' };
    }
    return dead ? null : reply;
  }

  function friendsLeave(): void {
    for (const c of flock) {
      c.state = 'leave';
      c.burst = 2;
    }
    if (reduce) flock = [];
  }

  function showIntro(trouble?: FlightTrouble): void {
    flightNo += 1;
    mode = 'intro';
    rows = [];
    row = null;
    dom.choices.replaceChildren();
    openingOver();
    hudShown(false);
    dom.help.classList.remove('is-on');
    showPanel(dom.result, false);
    showPanel(dom.trouble, false);
    showPanel(dom.intro, true);
    const none = !difficulty;
    // With no difficulty at all the variety has no round yet, which differs from one difficulty running short.
    const why = trouble ?? (none ? 'notOffered' : undefined);
    dom.introTrouble.hidden = !why;
    dom.introTrouble.textContent = why ? fill(t[why], { dialect: config.dialectName }) : '';
    dom.go.textContent = trouble === 'offline' ? t.retry : t.start;
    dom.go.disabled = none;
    refreshDay();
    drawGoals(dom.goals);
    dom.back.classList.add('is-on');
    dom.today.classList.add('is-on');
    dom.birdName.classList.add('is-on');
    sound.setWind(0);
    friendsLeave();
    if (trouble && lastInput === 'key') focusSoon(dom.go);
  }

  async function begin(d: GameDifficulty, from: 'intro' | 'result' | 'trouble'): Promise<void> {
    if (starting) return;
    starting = true;
    sound.wake();
    const btn = from === 'intro' ? dom.go : from === 'result' ? dom.again : dom.retry;
    const label = from === 'intro' ? t.start : from === 'result' ? t.again : t.retry;
    btn.disabled = true;
    btn.textContent = t.loading;
    const reply = await call(() => host.start(d));
    starting = false;
    if (!reply) return;
    btn.disabled = false;
    btn.textContent = label;
    if (!reply.ok) showIntro(reply.trouble);
    else if (!reply.data.questions.length) showIntro('unavailable');
    else play(reply.data.questions, from === 'intro');
  }

  function play(questions: FlightQuestionShown[], fromIntro: boolean): void {
    flightNo += 1;
    mode = 'play';
    order = questions.map((q, i) => ({ index: i, q, choices: q.options.map((_, j) => j), again: false, result: null, right: null }));
    qi = -1;
    rows = [];
    row = null;
    score = 0;
    combo = 0;
    bestCombo = 0;
    maxFlock = 0;
    stats = { golden: 0, loops: 0, misses: 0 };
    floaters = [];
    bird.sought = null;
    bird.since = -1;
    bird.out = 0;
    bird.turn = 0;
    bird.dash = 0;
    bird.queued = null;
    refreshDay();
    fresh = [];
    shake = 0;
    tailwind = 0;
    finale = false;
    slowmo = 0;
    praise = null;
    count = null;
    friendsLeave();
    for (const id of starIds) cancel(id);
    starIds = [];
    for (const star of dom.stars.children) star.classList.remove('is-on');
    dom.comboText.textContent = '';
    dom.combo.classList.remove('is-on');
    dom.back.classList.remove('is-on');
    dom.today.classList.remove('is-on');
    dom.birdName.classList.remove('is-on');
    dom.word.textContent = '';
    setHint('');
    showPanel(dom.intro, false);
    showPanel(dom.result, false);
    showPanel(dom.trouble, false);
    dom.introTrouble.hidden = true;
    hudShown(true);
    helpShown = false;
    sound.wake();
    sound.setWind(WIND_FLYING);
    bird.x = bird.tx = W / 2;
    drawStones();
    if (fromIntro && !reduce) {
      // the flight opens on the pigeon rushing past; the first word is called as the eye falls in behind it
      hudShown(false);
      opening.t = 0;
      opening.cued = false;
      dom.wrap.classList.add('is-opening');
      sound.coo();
      sound.rush(1.1, 0.4);
      host.haptic('tap');
    } else flightLater(next, 500);
  }

  function openingOver(): void {
    opening.t = -1;
    dom.wrap.classList.remove('is-opening');
  }

  function updateOpening(dt: number): void {
    if (opening.t < 0) return;
    opening.t += dt;
    if (opening.t >= OPENING_CUE && !opening.cued) {
      opening.cued = true;
      dom.wrap.classList.remove('is-opening');
      sound.rush(0.8, 0.3);
      hudShown(true);
      next();
    }
    if (opening.t >= OPENING) openingOver();
  }

  function skipOpening(): void {
    if (opening.t >= 0 && opening.t < OPENING_CUE) {
      sound.wake();
      opening.t = OPENING_CUE;
    }
  }

  /** Writes a word as large as its cloud holds it on one line, or on two where that lets it stay larger. */
  function fitName(c: Spot): void {
    if (!measure) return;
    const grown = clamp(cssW / W, 1, 1.4);
    const wide = c.w * 0.76 * (cssW / W);
    measure.font = `750 100px ${family}`;
    const long = (text: string): number => measure.measureText(text).width / 100;
    const words = c.text.split(/\s+/);
    const halves = words.slice(1).map((_, i) => Math.max(long(words.slice(0, i + 1).join(' ')), long(words.slice(i + 1).join(' '))));
    const one = wide / long(c.text);
    const whole = one >= 15 * grown || !halves.length;
    const half = Math.min(...halves);
    const size = clamp(whole ? one : wide / half, 13, 19 * grown);
    const first = halves.indexOf(half) + 1;
    c.said = { lines: whole ? [c.text] : [words.slice(0, first).join(' '), words.slice(first).join(' ')], size: (size * W) / cssW, family, rtl: c.said.rtl };
    c.name.style.fontSize = `${size.toFixed(1)}px`;
    c.name.style.whiteSpace = whole ? 'nowrap' : '';
    c.name.style.width = whole ? '' : `${Math.ceil(half * size) + 22}px`;
  }

  /** How far above the row's own height a lane's cloud waits; in half a screen they all wait lower, clear of the question. */
  const highOf = (lane: number, n: number): number => (n > 3 ? (lane % 2 ? 34 : -52) : n > 2 && cssH >= 560 ? (lane % 2 ? 36 : -34) : 0) - (cssH >= 560 ? 0 : n > 3 ? 44 : 24);

  function makeSpot(e: Entry, option: number, i: number, n: number, rtl: boolean, golden: boolean): Spot {
    const laneW = W / n;
    // three or more stand in two rows, one lane low and the next one high, so that each is wide enough for its word
    const cw = n > 3 || (n > 2 && cssH >= 560) ? 150 : Math.min(laneW * 0.94, 176);
    const lane = rtl ? n - 1 - i : i;
    const text = e.q.options[option] ?? '';
    const name = h('span', { class: 'kv-name', text });
    if (e.q.optionsKurdish) kurdish(name, true);
    const button = h('button', { class: 'kv-choice', attrs: { type: 'button' } }, name);
    button.disabled = true;
    const spot: Spot = {
      option,
      text,
      x: clamp(laneW * (lane + 0.5), cw / 2 - 6, W - cw / 2 + 6),
      w: cw,
      high: highOf(lane, n),
      passed: 0,
      seed: 101 + qi * 7 + i * 3 + (e.again ? 500 : 0),
      burst: -1,
      golden,
      state: 'idle',
      tint: 0,
      grow: 0.8,
      full: 1,
      fade: 0,
      label: 1,
      said: { lines: [text], size: 15, family, rtl: (e.q.optionsKurdish ? config.kurdishDir : config.dir) === 'rtl' },
      aim: 0,
      pulse: 0,
      button,
      name,
      place: '',
      seen: '',
    };
    button.addEventListener(
      'pointerdown',
      (ev) => {
        if (ev.button !== 0) return;
        lastInput = 'pointer';
        sound.wake();
        pick(spot);
      },
      { signal },
    );
    button.addEventListener('click', () => pick(spot), { signal });
    button.addEventListener(
      'focus',
      () => {
        if (row && !row.picked && row.clouds.includes(spot)) bird.tx = spot.x;
      },
      { signal },
    );
    dom.choices.append(button);
    fitName(spot);
    return spot;
  }

  function next(): void {
    qi += 1;
    dom.choices.replaceChildren();
    if (qi >= order.length) {
      void finish();
      return;
    }
    const e = order[qi];
    if (!e) return;
    const golden = e.q.golden && !e.again;
    const rtl = (e.q.optionsKurdish ? config.kurdishDir : config.dir) === 'rtl';
    const r: Row = {
      entry: e,
      lesson: null,
      shown: 0,
      picked: false,
      judged: false,
      choice: null,
      aimed: null,
      clouds: [],
      outcome: null,
      pickedAt: 0,
      judgedAt: 0,
      leaving: false,
      ready: false,
      focusWanted: lastInput === 'key',
    };
    r.clouds = e.choices.map((option, i) => makeSpot(e, option, i, e.choices.length, rtl, golden));
    rows.push(r);
    row = r;
    if (!drag) bird.tx = W / 2;
    dom.word.classList.add('is-out');
    flightLater(() => {
      dom.word.textContent = e.q.prompt;
      kurdish(dom.word, e.q.promptKurdish);
      dom.word.classList.remove('is-out');
      // the live line carries the word too, so a screen reader hears what is asked as each question comes
      const said = srOnly(e.q.prompt, e.q.promptKurdish);
      if (golden) setHint('golden', said, sunIcon(), h('b', { text: t.golden }), h('span', { text: askLine(e) }));
      else setHint('', said, h('span', { text: askLine(e) }));
    }, 180);
    if (!helpShown) {
      helpShown = true;
      flightLater(() => {
        if (row && !row.picked && !toasting) dom.help.classList.add('is-on');
      }, 900);
    }
    drawStones();
  }

  function laneAt(r: Row, x: number): Spot | null {
    let best: Spot | null = null;
    for (const c of r.clouds) if (!best || Math.abs(c.x - x) < Math.abs(best.x - x)) best = c;
    return best;
  }

  function pick(c: Spot | null): void {
    if (!c || mode !== 'play' || !row || row.picked || !row.clouds.includes(c) || (row.clouds[0]?.fade ?? 0) < 0.5) return;
    row.picked = true;
    row.choice = c;
    row.pickedAt = clock;
    first = false;
    bird.tx = c.x;
    bird.burst = 0.45;
    finale = qi === order.length - 1;
    dom.help.classList.remove('is-on');
    sound.swoosh();
    host.haptic('tap');
    void sendAnswer(row);
  }

  async function sendAnswer(r: Row): Promise<void> {
    const choice = r.choice;
    if (!choice) return;
    const no = flightNo;
    const reply = await call(() => host.answer(r.entry.index, choice.option));
    if (!reply || no !== flightNo || r.outcome) return;
    if (!reply.ok) {
      trouble(reply.trouble, () => void sendAnswer(r));
      return;
    }
    r.outcome = reply.data;
  }

  function addFriend(): void {
    const used = new Set(flock.filter((c) => c.state !== 'leave').map((c) => c.slot));
    const slot = [0, 1, 2, 3].find((s) => !used.has(s));
    if (slot === undefined) return;
    const kind = friendsKinds[slot % friendsKinds.length]!;
    // with motion reduced a friend is simply there in its place, rather than flying in from the side
    const [sx, sy, sz] = SLOTS[slot] ?? [0, 0, 0];
    flock.push({
      at: reduce ? [sx, sy, sz] : [Math.sign(sx) * 5, 1.6, 2.4],
      slot,
      plume: plumageOf(kind),
      state: reduce ? 'fly' : 'join',
      off: Math.random() * 3,
      burst: 1.2,
      move: null,
      pending: null,
      sway: 0,
      surge: 0,
      lift: 0,
      o: newPose(),
    });
    maxFlock = Math.max(maxFlock, flock.filter((c) => c.state !== 'leave').length);
    sound.join();
  }

  function loseFriend(): void {
    const here = flock.filter((c) => c.state !== 'leave');
    const c = here[here.length - 1];
    if (!c) return;
    if (reduce) flock = flock.filter((f) => f !== c);
    else {
      c.state = 'leave';
      c.burst = 2;
    }
  }

  function judge(r: Row, out: FlightOutcome): void {
    r.judged = true;
    r.judgedAt = clock;
    const c = r.choice;
    const e = r.entry;
    if (!c) return;
    e.right = out.answer;
    e.result = out.correct;
    c.state = out.correct ? 'right' : 'wrong';
    if (out.correct) {
      combo += 1;
      bestCombo = Math.max(bestCombo, combo);
      const value = c.golden ? 3 : 1;
      score += value;
      sound.chime(combo - 1, c.golden);
      // the turn through the cloud is enough for one word: more of it is kept for what stands out
      const more = c.golden || finale ? 'loop' : combo >= 3 && combo % 3 === 0 ? 'double' : null;
      if (more) bird.queued = { kind: more, dir: combo % 2 ? 1 : -1 };
      host.haptic(c.golden || finale ? 'golden' : 'right');
      // a word of praise at each step of the streak, and the golden cloud's tailwind
      const word: FlightTextKey | undefined = c.golden ? 'praiseGolden' : finale ? (combo >= order.length ? 'perfect' : 'praiseFinish') : PRAISE[combo];
      // it waits until the pigeon has come back out of its way
      if (word) praise = { text: t[word], t: -0.6 };
      // what it was worth rises from the cloud once the ones about it have gone
      const from = pigeonAt();
      // half a screen has room for one of the two, and that beside the pigeon, since the card is just above
      if (cssH >= 560) floaters.push({ x: clamp(from.x, 34, W - 34), y: from.y - 40, t: -0.16, value });
      else if (!word) floaters.push({ x: from.x + (from.x > W / 2 ? -58 : 58), y: Math.max(from.y, 236), t: -0.16, value });
      if (c.golden) {
        stats.golden += 1;
        tailwind = 3.2;
        shake = 0.8;
      }
      if (finale) {
        shake = 0.6;
        scene?.scraps([GREEN, '#ffffff', '#fff3e4', '#e8f4ff', plume.wing, ...flock.map((f) => f.plume.wing)], reduce ? 0 : 40);
      }
      bird.burst = 0.7;
      setHint('right', srOnly(fill(t.inARow, { n: num(combo) })), icon(ICONS.check), h('span', {}, meaningLine(e)));
      if (combo % 2 === 0) addFriend();
    } else {
      combo = 0;
      for (const o of r.clouds)
        if (o.option === out.answer) {
          o.state = 'right';
          o.pulse = 1;
          if (!reduce) r.lesson = o;
        }
      // a missed word comes back once, two words later while it is still fresh, with its clouds in a new order
      if (!out.done) {
        order.splice(Math.min(order.length, qi + 3), 0, { ...e, choices: shuffle(e.choices, 977 + qi), again: true, result: null, right: null });
      }
      stats.misses += 1;
      sound.miss();
      host.haptic('wrong');
      bird.wobble = 1;
      if (!reduce) {
        scene?.feathers(plume.wing, 6);
        shake = 0.8;
      }
      setHint('miss', h('span', {}, meaningLine(e)));
      loseFriend();
    }
    // each judged cloud's button carries how it turned out, so the outcome is in the page and not only in the painting
    for (const o of r.clouds) if (o.state !== 'idle') o.button.dataset.state = o.state;
    dom.comboText.textContent = fill(t.inARow, { n: num(combo) });
    dom.combo.classList.toggle('is-on', combo >= 3);
    drawStones();
    finale = false;
    checkGoals();
  }

  async function finish(): Promise<void> {
    mode = 'result';
    row = null;
    hudShown(false);
    dom.help.classList.remove('is-on');
    dom.choices.replaceChildren();
    checkGoals(true);
    const no = flightNo;
    const reply = await call(() => host.finish());
    if (!reply || no !== flightNo) return;
    if (!reply.ok) {
      trouble(reply.trouble, () => void finish());
      return;
    }
    results(reply.data);
  }

  function results(f: FlightFinish): void {
    const firsts = order.filter((e) => !e.again);
    const total = firsts.length;
    const stars = flightStars(f.firstTry, total);
    const newBest = bestCombo >= 3 && bestCombo > saved.best.streak;
    save({ ...saved, best: bestAfter(saved, { streak: bestCombo, stars, score }) });
    drawGoals(dom.resultGoals);
    const every = total > 0 && f.firstTry >= total;
    dom.score.textContent = every ? t.every : fill(t.firstTryOf, { correct: num(f.firstTry), n: num(f.firstTry), total: num(total) });
    dom.stars.setAttribute('aria-label', fill(t.starsLabel, { n: num(stars), total: num(3) }));
    dom.best.replaceChildren(newBest ? h('span', {}, icon(ICONS.bolt), h('span', { text: `${t.newBest} · ${fill(t.inARow, { n: num(bestCombo) })}` })) : '');
    dom.counted.textContent = f.counted ? t.counted : fill(t.notCounted, { needed: num(f.needed), correct: num(f.firstTry) });
    dom.streak.textContent = num(bestCombo);
    dom.flock.textContent = num(maxFlock + 1);
    dom.points.textContent = num(reduce ? score : 0);
    const missed = firsts.filter((e) => e.result !== true);
    if (missed.length) {
      dom.review.replaceChildren(
        h('p', { text: t.practise }),
        h(
          'ul',
          {},
          ...missed.map((e) => {
            const prompt = bdi(e.q.prompt, e.q.promptKurdish);
            const answer = bdi(rightText(e), e.q.optionsKurdish);
            const [word, meaning] = e.q.ask === 'word' ? [answer, prompt] : [prompt, answer];
            return h('li', {}, h('b', {}, word), meaning);
          }),
        ),
      );
    } else dom.review.replaceChildren(h('p', {}, icon(ICONS.check), h('span', { text: t.clearSky })));
    flightLater(
      () => {
        showPanel(dom.result, true);
        focusSoon(dom.again);
        if (!reduce) count = { to: score, t: 0 };
        starIds = [...dom.stars.children].slice(0, stars).map((el, i) =>
          flightLater(
            () => {
              el.classList.add('is-on');
              sound.chime(2 + i * 2, i === 2);
              host.haptic('star');
            },
            (reduce ? 200 : 650) + i * 360,
          ),
        );
      },
      reduce ? 300 : 900,
    );
  }

  function trouble(kind: FlightTrouble, retry: () => void): void {
    troubleKind = kind;
    troubleRetry = retry;
    dom.troubleText.textContent = t[kind];
    dom.retry.textContent = t.retry;
    dom.retry.disabled = false;
    hudShown(false);
    dom.help.classList.remove('is-on');
    showPanel(dom.trouble, true);
    focusSoon(dom.retry);
  }

  function onRetry(): void {
    // a round too old to go on cannot be retried, so a new one is started at the same difficulty
    if (troubleKind === 'expired') {
      if (difficulty) void begin(difficulty, 'trouble');
      else showIntro();
      return;
    }
    const again = troubleRetry;
    troubleKind = null;
    troubleRetry = null;
    showPanel(dom.trouble, false);
    if (mode === 'play') hudShown(true);
    again?.();
  }

  // ── moves: a barrel roll, a double roll, a loop, and the corkscrew through a cloud; friends follow a beat apart
  function startMove(f: Flier, kind: MoveKind, dir = 1): void {
    if (!reduce) f.move = { kind, dir, t: 0 };
  }
  function teamMove(kind: MoveKind, dir: number): void {
    startMove(bird, kind, dir);
    if (kind !== 'corkscrew') sound.rush(1.2, 0.28);
    flock
      .filter((c) => c.state === 'fly')
      .forEach((c, i) => {
        c.pending = { kind, dir, at: clock + 0.13 * (i + 1) };
      });
  }
  // a tap on the pigeon rolls it, the other way each time; a third quick tap sends it round a loop
  function tapBird(): void {
    if (bird.move || bird.dash > 0.3) return;
    sound.wake();
    bird.taps = clock - bird.tapAt < 1.6 ? bird.taps + 1 : 0;
    bird.tapAt = clock;
    bird.dir = -bird.dir;
    teamMove(bird.taps >= 2 ? 'loop' : 'roll', bird.dir);
    if (bird.taps >= 2) {
      bird.taps = 0;
      if (mode === 'play') {
        stats.loops += 1;
        checkGoals();
      }
    }
  }

  /** A wrong cloud is a heavy one: the pigeon is thrown back out of it, to its own place. */
  function bounceOff(): void {
    bird.o.fold = 0.3;
    bird.burst = 0.9;
  }

  /** The pigeon shoots into a cloud: it turns over once along its path, and the air rushes as it comes out again. */
  function shootInto(c: Spot): void {
    c.burst = 0;
    flightLater(() => sound.rush(0.62, 0.24), 90);
    startMove(bird, 'corkscrew', 1);
    for (const f of flock) if (f.state === 'fly') startMove(f, 'corkscrew', -1);
    // out of the right cloud the moment hangs for a beat
    if (c.state === 'right') hitStop = 0.12;
  }

  const pigeonAt = (): { x: number; y: number } => scene?.birdAt() ?? { x: bird.x, y: BIRD_Y };

  // on the first panel the pigeon hovers just above it
  const toLogical = (px: number): number => (px / Math.max(1, dom.stage.clientHeight)) * H;
  /** The middle of what the panel that ends a flight leaves of the sky. */
  const overResult = (): number => clamp((toLogical(dom.result.offsetTop) - 34 + toLogical(config.insets.top)) / 2, 70, H * 0.45);
  const holdY = (): number => clamp(toLogical(dom.intro.offsetTop) - 118, 150, H * 0.52);

  /** Its name goes over it. On a short screen it keeps its room: first the name gives way, then the day's goals. */
  function makeRoom(): void {
    const name = Math.round((holdY() / H) * cssH - 80);
    const goalsEnd = dom.today.offsetTop + dom.today.offsetHeight;
    dom.birdName.style.top = `${name}px`;
    dom.birdName.classList.toggle('is-tight', name - dom.birdName.offsetHeight / 2 < goalsEnd + 6);
    dom.today.classList.toggle('is-tight', name + 36 < goalsEnd);
  }

  // ── each frame
  function update(dt: number): void {
    clock += dt;
    const bound = mode === 'play' && !!row && row.picked && !row.judged;
    const lesson = row?.lesson ?? null;

    // ── the pigeon's way to a cloud: the chosen one, and after a miss the right one, once that has been read
    const sought = mode !== 'play' || reduce || !row?.picked ? null : lesson ? (row.shown > LESSON ? lesson : null) : row.judged ? null : row.choice;
    if (row && sought && sought !== bird.sought) {
      bird.sought = sought;
      bird.way = 0;
      bird.since = -1;
      bird.tx = sought.x;
      bird.burst = 0.45;
    }
    if (row && bird.sought && bird.since < 0) {
      const known = !!lesson || !!row.outcome;
      const before = bird.way;
      bird.way = Math.min(known ? 1 : HOLD, before + dt / FLIGHT);
      // the rush of air begins a little ahead, so that it is loudest as the pigeon goes in
      if (before <= RUSHES && bird.way > RUSHES && (lesson || row.outcome?.correct)) sound.rush(0.95, 0.45);
      bird.out = outOn(bird.way);
      if (bird.way >= 1) {
        if (!lesson && row.outcome) judge(row, row.outcome);
        bird.since = 0;
        bird.thrown = bird.sought.state === 'wrong';
        if (bird.thrown) bounceOff();
        else shootInto(bird.sought);
      }
    } else if (bird.since >= 0) {
      bird.since += dt;
      bird.out = outAfter(bird.since, bird.thrown);
    }
    const diving = !!bird.sought && (bird.since < 0 ? DIVE < bird.way : !bird.thrown && bird.since < 0.16);
    bird.dash += ((diving ? 1 : 0) - bird.dash) * Math.min(1, dt * (diving ? 9 : 3));
    bird.turn += ((bird.sought && bird.since < 0 ? 1 : 0) - bird.turn) * Math.min(1, dt * (bird.since < 0 ? 9 : 5));

    // ── the clouds of a question gather where they stand and keep their places, until the eye has come through the one that was hit
    for (const r of rows) {
      const waiting = r === row && !r.picked;
      if (waiting) r.aimed = laneAt(r, bird.x);
      // the cloud ahead is marked only for someone who steers: a tap goes to any of them
      const steering = lastInput === 'key' || !!drag?.moved;
      const gate = r.clouds.find((c) => c.burst >= 0) ?? null;
      const since = clock - r.judgedAt;
      for (const c of r.clouds) {
        if (c.burst >= 0) c.burst += dt;
        c.passed = c.burst >= 0 ? passedAfter(c.burst) : 0;
        const aimed = waiting && steering && r.aimed === c;
        // while a flight opens the eye still turns: they wait until it looks their way
        if (waiting && (opening.t < 0 || opening.t > OPENING - 0.4)) c.fade = Math.min(1, c.fade + dt * 1.9);
        else if (r.leaving || (gate && c !== gate) || (c.state === 'wrong' && !reduce && since > 0.7)) c.fade = Math.max(0, c.fade - dt * 2.5);
        c.aim += ((aimed ? 1 : 0) - c.aim) * Math.min(1, dt * 8);
        const growTo = c.state === 'wrong' ? 0.96 : c.state === 'right' ? 1.08 + c.pulse * 0.08 : 1 + c.aim * 0.12;
        c.full += (growTo - c.full) * Math.min(1, dt * 5);
        // a wrong one shivers from the knock
        const knock = c.state === 'wrong' && !reduce ? 0.1 * Math.exp(-5 * since) * Math.sin(24 * since) : 0;
        c.grow = c.full * (waiting ? mix(0.78, 1, smooth(c.fade)) : 1) + knock;
        c.pulse = Math.max(0, c.pulse - dt * 0.7);
        // the one flown through at once stays white: green marks the one that is shown after a miss
        if (c.state !== 'idle' && c.burst < 0) c.tint = Math.min(1, c.tint + dt * 3.4);
        // a word laid over its cloud by the page goes just before the pigeon would fly beneath it
        const laid = !LOOKS[look]!.words;
        const gone = c.burst >= 0 || (laid && !reduce && c === bird.sought && bird.since < 0 && bird.way > 0.84);
        const labelTo = gone ? 0 : (r.judged && c.state !== 'right' && c !== r.choice) || (waiting && steering && !aimed) ? 0.45 : 1;
        c.label += (labelTo - c.label) * Math.min(1, dt * (gone ? (laid ? 24 : 9) : 10));
      }
    }
    if (mode === 'play' && row?.picked && !row.judged && reduce && row.outcome && clock - row.pickedAt > 0.35) judge(row, row.outcome);
    if (mode === 'play' && row?.judged) {
      const hit = row.lesson ?? row.choice;
      if (row.lesson) row.shown += dt;
      if (reduce) {
        if (clock - row.judgedAt > 1.6) {
          row.leaving = true;
          next();
        }
      } else if (hit && (hit.burst > NEXT || (hit.state === 'wrong' && clock - row.judgedAt > LESSON))) next();
    }
    rows = rows.filter((r) => r === row || r.clouds.some((c) => c.fade > 0 && c.passed < 1));

    // ── the pigeon steers toward the finger, banks into the turn, beats its wings, and shuts them to dive into a cloud
    updateOpening(dt);
    if (mode === 'intro') makeRoom();
    if (mode !== 'play') bird.tx = W / 2;
    bird.x += (bird.tx - bird.x) * Math.min(1, dt * (row?.picked ? 4.4 : mode === 'play' ? 3.4 : 2));
    bird.wobble = Math.max(0, bird.wobble - dt * 1.4);
    const bankTo = clamp((bird.tx - bird.x) / 42, -1, 1) + bird.wobble * Math.sin(clock * 17) * 0.7;
    bird.o.bank += (bankTo - bird.o.bank) * Math.min(1, dt * 6);
    bird.o.fold += ((diving ? 0.86 : 0) - bird.o.fold) * Math.min(1, dt * (diving ? 11 : 7));
    shake = Math.max(0, shake - dt * 2.4);
    // the last word's cloud comes on slowly, so the finish can be savoured
    const savour = finale && bound && bird.way > DIVE;
    slowmo += ((savour ? 1 : 0) - slowmo) * Math.min(1, dt * 6);
    tailwind = Math.max(0, tailwind - dt);
    if (praise) {
      praise.t += dt;
      if (praise.t > 1.3) praise = null;
    }
    bird.burst = Math.max(0, bird.burst - dt);
    bird.o.time = clock;
    const beat = bird.burst > 0 || (bound && !diving) || (!diving && clock % 3.2 < 1.4);
    const strong = !reduce && (bird.burst > 0 || (bound && !diving));
    if (flap(bird.o, dt, bird.o.fold < 0.3 && beat, reduce ? 5 : strong ? 23 : 15) && strong && mode === 'play') sound.wing(bird.since < 0 ? 0.4 : 0.26);
    if (bird.queued && !diving && !bird.move && bird.o.fold < 0.3) {
      teamMove(bird.queued.kind, bird.queued.dir);
      bird.queued = null;
    }
    if (mode === 'intro' && !bird.move && clock > bird.idleAt) {
      if (!reduce) teamMove(Math.random() < 0.35 ? 'loop' : 'roll', Math.random() < 0.5 ? -1 : 1);
      bird.idleAt = clock + 6 + Math.random() * 4;
    }
    runMove(bird, dt);

    // ── the flock: friends fly in from the side to their places alongside, and one peels away after a miss
    for (const c of flock) {
      c.burst = Math.max(0, c.burst - dt);
      c.o.time = clock + c.off;
      const [sx, sy, sz] = SLOTS[c.slot] ?? [0, 0, 0];
      const side = Math.sign(sx) || 1;
      const leaving = c.state === 'leave';
      const drift = reduce ? 0 : 1;
      const to = leaving
        ? [c.at[0] + side * 3, c.at[1] + 1.4, c.at[2] - 3]
        : [
            sx + side * bird.dash * 0.7 + Math.sin(clock * 0.9 + c.off * 2) * 0.12 * drift,
            sy + bird.dash * 0.85 + Math.sin(clock * 1.3 + c.off * 3) * 0.1 * drift,
            sz + Math.sin(clock * 0.7 + c.off) * 0.22 * drift,
          ];
      const k = Math.min(1, dt * (c.state === 'join' ? 1.7 : 2.6));
      const vx = (to[0]! - c.at[0]) * k;
      c.at[0] += vx;
      c.at[1] += (to[1]! - c.at[1]) * k;
      c.at[2] += (to[2]! - c.at[2]) * k;
      if (c.state === 'join' && Math.hypot(to[0]! - c.at[0], to[1]! - c.at[1], to[2]! - c.at[2]) < 0.3) c.state = 'fly';
      const lean = c.state === 'fly' ? bird.o.bank * 0.8 : clamp(dt > 0 ? vx / dt / 5 : 0, -1, 1);
      c.o.bank += (lean - c.o.bank) * Math.min(1, dt * 5);
      c.o.fold += ((diving && !leaving ? 0.9 : 0) - c.o.fold) * Math.min(1, dt * 8);
      if (c.pending && clock >= c.pending.at) {
        startMove(c, c.pending.kind, c.pending.dir);
        c.pending = null;
      }
      runMove(c, dt);
      const friendBeat = c.burst > 0 || leaving || (bound && !diving) || (!diving && (clock + c.off) % 3.2 < 1.5);
      flap(c.o, dt, c.o.fold < 0.3 && friendBeat, reduce ? 5 : c.burst > 0 || bound ? 21 : 15.5);
    }
    flock = flock.filter((c) => !(c.state === 'leave' && (Math.abs(c.at[0]) > 9 || c.at[1] > 8)));

    for (const f of floaters) f.t += dt / 0.9;
    floaters = floaters.filter((f) => f.t < 1);
    if (count) {
      count.t += dt / 0.9;
      const e = 1 - Math.pow(1 - Math.min(1, count.t), 3);
      dom.points.textContent = num(Math.round(count.to * e));
      if (count.t >= 1) count = null;
    }
    // a flight runs from morning light into the warmth of evening, and ends in it
    const day = mode === 'play' ? clamp01(Math.max(0, qi) / Math.max(1, order.length - 1)) : mode === 'result' ? 1 : 0.12;
    dusk += (day - dusk) * Math.min(1, dt * 0.6);
  }

  /** Lays each cloud's button over the cloud, and lets it be pressed once the cloud has come in. */
  function placeButtons(): void {
    const r = row;
    if (!r) return;
    const ready = mode === 'play' && !r.picked && (r.clouds[0]?.fade ?? 0) >= 0.5;
    if (ready !== r.ready) {
      r.ready = ready;
      touchedAt = clock;
      for (const c of r.clouds) c.button.disabled = !ready;
    }
    const sx = cssW / W;
    const sy = cssH / H;
    for (const c of r.clouds) {
      const at = scene ? scene.cloudAt(c) : { x: c.x, y: WAIT_Y - c.high, scale: 1 };
      const shown = at ? c.fade * c.label : 0;
      const seen = `${shown < 0.02 ? 0 : shown.toFixed(2)} ${c.aim > 0.5} ${c.state}`;
      if (seen !== c.seen) {
        c.seen = seen;
        c.button.style.opacity = String(shown < 0.02 ? 0 : shown.toFixed(2));
        c.button.classList.toggle('is-aimed', c.aim > 0.5);
      }
      if (!at) continue;
      const place = `translate(${(at.x * sx).toFixed(1)}px, ${((at.y + c.w * 0.035 * Math.min(at.scale, 3)) * sy).toFixed(1)}px) translate(-50%, -50%) scale(${(Math.min(at.scale, 3) * mix(0.8, 1, c.grow)).toFixed(3)})`;
      if (place === c.place) continue;
      c.place = place;
      c.button.style.width = `${Math.round(c.w * sx)}px`;
      c.button.style.height = `${Math.round(c.w * 0.72 * sy)}px`;
      c.button.style.transform = place;
    }
    moveHand(r, sx, sy);
    if (ready && r.focusWanted) {
      r.focusWanted = false;
      laneAt(r, bird.tx)?.button.focus({ preventScroll: true });
    }
  }

  /** Goes from cloud to cloud and taps at each, so that nobody has to read how it is played; it favours none of them. */
  function moveHand(r: Row, sx: number, sy: number): void {
    const u = (clock - touchedAt - HAND_AFTER) / HAND_STEP;
    const on = first && r.ready && !drag && lastInput === 'pointer' && u >= 0;
    dom.hand.classList.toggle('is-on', on);
    if (!on) return;
    const n = r.clouds.length;
    const step = Math.floor(u);
    const spot = (i: number): { x: number; y: number } => {
      const c = r.clouds[((i % n) + n) % n]!;
      const at = scene?.cloudAt(c) ?? { x: c.x, y: WAIT_Y - c.high, scale: 1 };
      return { x: at.x, y: at.y + c.w * 0.17 * at.scale };
    };
    const to = spot(step);
    const from = reduce || step === 0 ? to : spot(step - 1);
    const go = easeInOut(clamp01((u - step) / 0.35));
    const tap = reduce ? 0 : Math.max(0, 1 - Math.abs(u - step - 0.56) / 0.12);
    dom.hand.style.transform = `translate(${(mix(from.x, to.x, go) * sx).toFixed(1)}px, ${((mix(from.y, to.y, go) - 9 * tap) * sy).toFixed(1)}px) scale(${(1 - 0.12 * tap).toFixed(3)})`;
  }

  // ── painting
  /** A body is borne up by each stroke down, and sinks a little between two. */
  const borne = (o: Pose): number => (reduce ? 0 : 0.045 * Math.cos(o.phase) * (1 - o.glide) * (1 - o.fold));
  function render(dt: number): void {
    if (!scene) return;
    const state: SceneState = {
      view: mode === 'play' ? 'play' : mode === 'result' ? 'result' : 'intro',
      hold: (mode === 'result' ? overResult() : holdY()) / H,
      lane: bird.x,
      goal: bird.sought,
      out: bird.out,
      turn: bird.turn,
      birds: [
        { at: [bird.sway / 60, bird.lift * 1.6 + borne(bird.o), bird.surge / 40], pose: bird.o, size: 1, tones: plume },
        ...flock.map((c) => ({ at: [c.at[0] + c.sway / 60, c.at[1] + c.lift * 1.6 + borne(c.o), c.at[2] + c.surge / 40] as const, pose: c.o, size: 0.86, tones: c.plume })),
      ],
      clouds: rows.flatMap((r) => r.clouds),
      dash: bird.dash,
      opening: opening.t,
      bound: mode === 'play' && !!bird.sought && bird.since < 0,
      day: dusk,
      shake,
      still: reduce,
    };
    scene.draw(dt, state);
  }

  // what is earned and the praise for it are drawn on the layer over the panels, which is left alone while it is bare
  let overBare = true;
  function renderOver(): void {
    const g = fxPen;
    if (!g) return;
    const nothing = !praise && !floaters.length;
    if (nothing && overBare) return;
    overBare = nothing;
    g.setTransform(S, 0, 0, S, 0, 0);
    g.clearRect(0, 0, W, H);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.direction = config.dir;
    if (praise && praise.t > 0) {
      const pt = praise.t;
      const pop = reduce ? 1 : pt < 0.25 ? 0.6 + 0.55 * Math.sin((pt / 0.25) * Math.PI * 0.75) : 1;
      const a = pt < 1 ? 1 : 1 - (pt - 1) / 0.3;
      g.save();
      g.translate(W / 2, BIRD_Y - (cssH < 560 ? 54 : 150 + (reduce ? 0 : pt * 16)));
      g.scale(pop, pop);
      g.globalAlpha = clamp01(a);
      g.font = `850 34px ${family}`;
      g.lineWidth = 7;
      g.strokeStyle = 'rgba(6, 48, 24, 0.62)';
      g.strokeText(praise.text, 0, 0, W - 32);
      g.fillStyle = '#ffffff';
      g.fillText(praise.text, 0, 0, W - 32);
      g.restore();
    }
    for (const f of floaters) {
      if (f.t < 0) continue;
      const e = 1 - Math.pow(1 - f.t, 3);
      const y = f.y - 24 * e;
      const text = figure(`+${num(f.value)}`);
      g.globalAlpha = Math.min(1, (1 - f.t) / 0.4);
      g.font = `800 26px ${family}`;
      g.lineWidth = 4;
      g.strokeStyle = 'rgba(6, 48, 24, 0.55)';
      g.strokeText(text, f.x, y);
      g.fillStyle = '#ffffff';
      g.fillText(text, f.x, y);
    }
    g.globalAlpha = 1;
  }

  // ── the loop: paused while the page is out of sight
  let raf = 0;
  let last: number | null = null;
  let timed = 0;
  let drawn = 0;
  /** The look is new to this page, and has not yet been drawn for as long as it takes to judge it. */
  let trying = false;
  /** Not judged yet: the first pictures wait for the land and for the page to settle. */
  let settling = true;
  /** This look has been kept up with for a while. */
  let steady = false;
  let quickest = 1;
  let slowest = 0;
  /** The least time asked for between two pictures, in seconds. */
  let least = 0;
  const freshTimes = (): void => {
    timed = 0;
    drawn = 0;
    quickest = 1;
    slowest = 0;
  };
  /** Times the pictures, and takes a simpler look once they keep coming late. */
  function pace(took: number): void {
    timed += took;
    drawn += 1;
    quickest = Math.min(quickest, took);
    slowest = Math.max(slowest, took);
    if (timed < TIMED) return;
    if (trying) tryLook(null);
    trying = false;
    const each = timed / drawn;
    // a phone that saves its battery draws thirty a second, evenly, and is not late
    const late = each > LATE || (each > SMOOTH && slowest - quickest > 0.012);
    if (!settling) {
      steady = !late;
      // the last look in the round draws every other picture, so it is late a little later
      if (late && look < STILL && (look < STILL - 1 || each > LATE * 1.3)) {
        look = Math.min(STILL, look + (each > LATE * 1.8 ? 2 : 1));
        keepLook(look);
        if (look === STILL) {
          host.undrawn(`too slow: ${Math.round(each * 1000)} ms a picture`);
          letGo();
          raise();
        } else fit();
        settling = true;
      }
    } else settling = false;
    freshTimes();
  }
  const frame = (now: number): void => {
    raf = 0;
    if (dead) return;
    // no more than sixty pictures a second, whatever the screen can show, and half of that while a panel is open or nobody touches it: it saves the battery
    const asked = LOOKS[look]!.halves || (steady && (mode !== 'play' || clock - touchedAt > QUIET)) ? 0.03 : 0.0105;
    // pictures asked for at two paces come unevenly without one of them being late, so they are never judged together
    if (asked !== least) freshTimes();
    least = asked;
    if (last !== null && (now - last) / 1000 < least) {
      raf = requestAnimationFrame(frame);
      return;
    }
    if (last !== null) pace((now - last) / 1000);
    const real = last === null ? 0 : Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;
    // the hit-stop eases the world to a third of its pace and straight back
    hitStop = Math.max(0, hitStop - real);
    const dt = real * (reduce ? 1 : (1 - 0.7 * Math.sin(Math.PI * clamp01(hitStop / 0.12))) * (1 - 0.55 * slowmo));
    update(dt);
    render(dt);
    placeButtons();
    renderOver();
    raf = requestAnimationFrame(frame);
  };
  const run = (): void => {
    if (raf || dead || document.hidden) return;
    last = null;
    raf = requestAnimationFrame(frame);
  };
  const halt = (): void => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };

  function fit(): void {
    if (dead) return;
    const b = dom.stage.getBoundingClientRect();
    cssW = b.width > 0 ? b.width : W;
    cssH = b.height > 0 ? b.height : cssW * 2;
    H = Math.round(clamp((W * cssH) / cssW, 340, 900));
    // in half a screen the question takes one row, or it would stand over the clouds
    dom.wrap.classList.toggle('kv-short', cssH < 560);
    BIRD_Y = Math.round(H * 0.72);
    WAIT_Y = H * ROW;
    const drawnAs = LOOKS[look]!;
    dom.wrap.classList.toggle('kv-simple', !drawnAs.film);
    // drawn coarsely, a word in the picture would blur: the page lays it over the cloud instead
    dom.wrap.classList.toggle('kv-painted', Boolean(drawnAs.words));
    // words stay sharp however softly the land is drawn
    S = Math.min(look < 3 ? 2 : 1.5, window.devicePixelRatio || 1);
    for (const [c, dots] of [[dom.canvas, Math.min(drawnAs.dots, window.devicePixelRatio || 1)], [dom.fx, S]] as const) {
      c.width = Math.round(W * dots);
      c.height = Math.round(H * dots);
    }
    scene?.resize(dom.canvas.width, dom.canvas.height, H, drawnAs);
    for (const r of rows) {
      for (const c of r.clouds) {
        c.place = '';
        c.high = highOf(Math.floor(c.x / (W / r.clouds.length)), r.clouds.length);
        fitName(c);
      }
    }
  }

  // ── input: tap a cloud to fly into it; drag to steer and let go to fly into the cloud ahead; arrows and Enter, or 1 to 4
  const toStage = (e: PointerEvent): { x: number; y: number } => {
    const b = dom.canvas.getBoundingClientRect();
    return { x: ((e.clientX - b.left) / (b.width || 1)) * W, y: ((e.clientY - b.top) / (b.height || 1)) * H };
  };
  let drag: { x0: number; moved: boolean } | null = null;
  dom.stage.addEventListener(
    'pointerdown',
    (e) => {
      touched('pointer');
      sound.wake();
      const el = e.target instanceof Element ? e.target : null;
      if (el?.closest('button, .kv-sheet, .kv-today')) return;
      if (opening.t >= 0 && !opening.cued) {
        skipOpening();
        return;
      }
      const p = toStage(e);
      const own = pigeonAt();
      if ((mode === 'play' || mode === 'intro') && Math.hypot(p.x - own.x, p.y - own.y) < 44) {
        tapBird();
        return;
      }
      if (mode !== 'play' || !row || row.picked) return;
      drag = { x0: p.x, moved: false };
      bird.tx = clamp(p.x, 40, W - 40);
    },
    { signal },
  );
  dom.stage.addEventListener(
    'pointermove',
    (e) => {
      if (!drag || !row || row.picked) return;
      const p = toStage(e);
      if (Math.abs(p.x - drag.x0) > 12) drag.moved = true;
      bird.tx = clamp(p.x, 40, W - 40);
    },
    { signal },
  );
  document.addEventListener(
    'pointerup',
    () => {
      if (drag?.moved && row && !row.picked) pick(laneAt(row, bird.tx));
      drag = null;
    },
    { signal },
  );
  document.addEventListener(
    'pointercancel',
    () => {
      drag = null;
    },
    { signal },
  );
  document.addEventListener(
    'keydown',
    (e) => {
      const el = e.target instanceof Element ? e.target : null;
      // keys typed elsewhere on the page around the flight are not the flight's
      if (el && el !== document.body && !dom.wrap.contains(el)) return;
      touched('key');
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (opening.t >= 0 && !opening.cued && e.key === 'Escape') {
        skipOpening();
        e.preventDefault();
        return;
      }
      if (mode !== 'play' || !row || row.picked || !row.ready || dom.trouble.classList.contains('is-on')) return;
      sound.wake();
      const onButton = !!el?.closest('button');
      const inChoices = !!el?.closest('.kv-choices');
      const digit = /^Digit([1-9])$/.exec(e.code)?.[1] ?? (/^[1-9]$/.test(e.key) ? e.key : null);
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const byX = [...row.clouds].sort((a, b) => a.x - b.x);
        const here = laneAt(row, bird.tx);
        const at = here ? byX.indexOf(here) : 0;
        const to = byX[clamp(at + (e.key === 'ArrowLeft' ? -1 : 1), 0, byX.length - 1)];
        if (to) {
          bird.tx = to.x;
          if (inChoices || !el || el === document.body) to.button.focus({ preventScroll: true });
        }
      } else if (e.key === 'ArrowUp' || ((e.key === 'Enter' || e.key === ' ') && !onButton)) pick(laneAt(row, bird.tx));
      else if (digit) {
        const c = row.clouds[Number(digit) - 1];
        if (!c) return;
        pick(c);
      } else return;
      e.preventDefault();
    },
    { signal },
  );
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        halt();
        sound.suspend();
      } else {
        sound.resume();
        run();
      }
    },
    { signal },
  );

  dom.skip.addEventListener('click', skipOpening, { signal });
  dom.sound.addEventListener(
    'click',
    () => {
      const muted = !sound.isMuted;
      sound.setMuted(muted);
      sound.wake();
      sound.setWind(mode === 'play' ? WIND_FLYING : 0);
      drawSound();
      save({ ...saved, muted });
    },
    { signal },
  );
  for (const [d, chip] of dom.levels) {
    chip.setAttribute('aria-pressed', String(d === difficulty));
    chip.addEventListener(
      'click',
      () => {
        if (chip.disabled) return;
        difficulty = d;
        for (const [o, b] of dom.levels) b.setAttribute('aria-pressed', String(o === d));
        dom.introTrouble.hidden = true;
        dom.introTrouble.textContent = '';
        dom.go.textContent = t.start;
        dom.go.disabled = false;
      },
      { signal },
    );
  }
  dom.go.addEventListener(
    'click',
    () => {
      if (difficulty && mode === 'intro') void begin(difficulty, 'intro');
    },
    { signal },
  );
  dom.again.addEventListener(
    'click',
    () => {
      if (difficulty && mode === 'result') void begin(difficulty, 'result');
    },
    { signal },
  );
  dom.retry.addEventListener('click', onRetry, { signal });
  for (const b of [dom.exit, dom.back, dom.done, dom.leave]) b.addEventListener('click', () => host.exit(), { signal });

  drawSound();
  fit();
  const watcher = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => fit());
  if (watcher) watcher.observe(root);
  else window.addEventListener('resize', fit, { signal });
  run();
  /** Gives back everything the world was drawn with. */
  function letGo(): void {
    if (scene) dom.canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
    scene = null;
  }
  /** Builds the world in the round, or lays it together from pictures where a phone cannot draw it. */
  const arrived = new Map<PictureName, HTMLImageElement>();
  function raise(): void {
    scene = null;
    if (look < STILL) {
      let why = 'no drawing in the round';
      try {
        const gl = dom.canvas.getContext('webgl2', { antialias: true, alpha: false });
        if (gl) {
          tryLook(look);
          trying = true;
          scene = makeScene(gl);
        }
      } catch (e) {
        why = e instanceof Error ? e.message : String(e);
      }
      if (!scene) {
        host.undrawn(why);
        look = STILL;
        keepLook(look);
      }
    }
    if (!scene) {
      // a canvas once asked for the round will not be drawn on in any other way
      const plain = dom.canvas.cloneNode() as HTMLCanvasElement;
      dom.canvas.replaceWith(plain);
      dom.canvas = plain;
      scene = makeStill(plain);
    }
    dom.wrap.classList.toggle('kv-plain', look === STILL);
    for (const [name, picture] of arrived) scene.picture(name, picture);
    fit();
  }
  // a phone may take the drawing away while the app is out of sight, and give it back
  dom.canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault();
      if (look === STILL) return;
      scene = null;
      // lost before the player's eyes, it was too much for the phone: it comes back simpler
      if (!document.hidden) {
        look = Math.min(STILL, look + 1);
        keepLook(look);
        if (look === STILL) raise();
      }
    },
    { signal },
  );
  dom.canvas.addEventListener('webglcontextrestored', () => look < STILL && raise(), { signal });
  let underWay = false;
  const setOff = (): void => {
    if (underWay || dead) return;
    underWay = true;
    raise();
    dom.loading.classList.add('is-gone');
    later(() => {
      dom.loading.hidden = true;
    }, 900);
    showIntro();
    bird.x = bird.tx = W / 2;
  };
  // the pictures the land is laid with, or only what the simplest look needs; until one is there, something plain stands in for it
  const wanted = look === STILL ? PICTURES.filter(([name]) => name === 'clouds') : PICTURES;
  let awaited = wanted.length;
  for (const [name, source] of wanted) {
    const picture = new Image();
    const done = (): void => {
      awaited -= 1;
      if (!awaited) setOff();
    };
    picture.onload = () => {
      arrived.set(name, picture);
      if (underWay) scene?.picture(name, picture);
      done();
    };
    picture.onerror = done;
    picture.src = source;
  }
  later(setOff, LAND_WAIT_MS);

  return {
    destroy(): void {
      if (dead) return;
      dead = true;
      halt();
      for (const id of timers) window.clearTimeout(id);
      timers.clear();
      life.abort();
      tryLook(null);
      letGo();
      watcher?.disconnect();
      sound.close();
      dom.wrap.remove();
      flock = [];
      rows = [];
      row = null;
    },
  };
}
