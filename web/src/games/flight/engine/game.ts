/**
 * The flight: a pigeon over painted land flies into the cloud that holds the answer. This runs the frame loop, the
 * birds, the clouds and their smoke, and the round as the host deals and grades it; the page around it is dom.ts.
 */
import {
  LETTER_BIRDS,
  LETTER_BIRDS_FOR_ALL,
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
import {
  PALETTES,
  carve,
  drawCloud,
  heap,
  makeCloud,
  paintCloud,
  paletteAt,
  pierceShadow,
  puffSprite,
  stampShadow,
  type Cloud,
  type Palette,
  type SleeveShape,
} from './clouds';
import { DIFFICULTIES, ICONS, buildDom, fill, h, icon, showPanel, sunIcon } from './dom';
import { GOAL_TEXT, bestAfter, dayOf, doneToday, goalMet, goalsOf, type GoalId } from './goals';
import { FILM_CUE, FILM_END, FILM_SKIP, drawFilm } from './hands';
import LAND_PICTURE from './land.webp';
import { TAU, TILE, W, clamp, clamp01, grainTile, hexRgb, mix, penOf, sheet, shuffle, type Pen } from './paint';
import { birdKind, drawPigeon, newPose, plumageOf, wingReach, type Pose, type Tones } from './pigeon';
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

/** One cloud of a row and the real button laid over it. */
interface Spot {
  option: number;
  text: string;
  x: number;
  w: number;
  cloud: Cloud;
  golden: boolean;
  state: 'idle' | 'right' | 'wrong';
  tint: number;
  grow: number;
  fade: number;
  label: number;
  aim: number;
  pulse: number;
  button: HTMLButtonElement;
  fit: { size: number; lines: string[]; width: number } | null;
  place: string;
}

interface Row {
  entry: Entry;
  y: number;
  picked: boolean;
  judged: boolean;
  choice: Spot | null;
  aimed: Spot | null;
  clouds: Spot[];
  outcome: FlightOutcome | null;
  pickedAt: number;
  judgedAt: number;
  leaving: boolean;
  rtl: boolean;
  ready: boolean;
  focusWanted: boolean;
}

interface Cut {
  x: number;
  y: number;
  seed: number;
  n: number;
}

interface Flier {
  x: number;
  y: number;
  o: Pose;
  move: Move | null;
  sway: number;
  surge: number;
  lift: number;
  burst: number;
  inC: Cloud | null;
  inHit: Spot | null;
  inRow: Row | null;
  cut: Cut | null;
  cutW: number;
  soon: boolean;
  emit: number;
  pal: Palette;
}

interface Bird extends Flier {
  tx: number;
  k: number;
  scale: number;
  climb: number;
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
  plume: Tones;
  state: 'join' | 'fly' | 'leave';
  off: number;
  pending: { kind: MoveKind; dir: number; at: number } | null;
}

/** Smoke and air in a pigeon's wake: a puff, a curl off a wing, a streak of air, or the ring where it bursts out. */
interface Wisp {
  kind: 'puff' | 'curl' | 'line' | 'ring';
  x: number;
  y: number;
  vx: number;
  vy: number;
  hold: number;
  keep: number;
  r: number;
  grow: number;
  life: number;
  span: number;
  a: number;
  st: number;
  hex: string;
  side: number;
  ang: number;
  spin: number;
  rad: number;
  radGrow: number;
  len: number;
}

interface Sleeve extends SleeveShape {
  c: Spot;
  r: Row;
  cut: number;
  max: number;
  t: number;
}

interface Feather {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  life: number;
  col: string;
}

interface Scrap extends Feather {
  w: number;
}

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  delay: number;
  r: number;
  done: boolean;
}

interface Floater {
  x: number;
  y: number;
  t: number;
  value: number;
}

/** Friends take these places in the V behind the pigeon. */
const SLOTS: ReadonlyArray<readonly [number, number]> = [
  [-48, 44],
  [48, 44],
  [-92, 86],
  [92, 86],
];
/** Each trick's length in seconds and how many times it turns the bird over. */
const MOVES: Readonly<Record<MoveKind, readonly [number, number]>> = { roll: [0.62, 1], double: [0.95, 2], loop: [1.05, 0], corkscrew: [0.3, 1] };
const PRAISE: Readonly<Partial<Record<number, FlightTextKey>>> = { 2: 'praise2', 3: 'praise3', 5: 'praise5', 8: 'praise8', 12: 'praise12' };
/** Pixels to a point, the sharpest first: a phone that cannot draw the flight in time draws it a step softer. */
const SHARPNESS = [2, 1.5, 1] as const;
/** A picture that takes longer than this is late, in seconds. A phone saving its battery draws thirty a second, which is not. */
const LATE = 0.04;
/** How long the pictures are timed before they are judged, in seconds. */
const TIMED = 1.2;
/** How long the flight waits for the land before it sets off over plain ground, in milliseconds. */
const LAND_WAIT_MS = 4000;
/** The land's own colour, shown until the land is there. */
const LAND = '#8fa46e';
/** The cool shade a bird casts on the land. */
const SHADE = '#16263a';
/** The app's green, thrown with the flock's feathers when a flight ends in a right answer. */
const GREEN = '#32d46b';
const easeInOut = (u: number): number => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);

/** Whether a bird colour is in the violet range the interface keeps out of: friends never wear it. */
function violet(kind: string): boolean {
  if (!/^#[0-9a-f]{6}$/i.test(kind)) return false;
  const [r, g, b] = hexRgb(kind);
  const max = Math.max(r, g, b);
  const c = max - Math.min(r, g, b);
  if (c < 8) return false;
  const sector = max === r ? ((g - b) / c + 6) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4;
  const hue = sector * 60;
  return hue >= 250 && hue <= 330;
}

function flap(o: Pose, dt: number, want: boolean, rate: number): void {
  if (want) {
    o.phase += rate * dt;
    o.glide = Math.max(0, o.glide - dt * 6);
  } else {
    // a few strokes, then the wings come to rest flat at the top of the beat and the bird glides
    const rest = Math.PI + Math.ceil((o.phase - Math.PI) / TAU - 1e-6) * TAU;
    o.phase += Math.min(rest - o.phase, rate * dt);
    if (rest - o.phase < 1e-3) o.glide = Math.min(1, o.glide + dt * 2.5);
  }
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

/** A rounded pill path, drawn by hand since not every browser's canvas has one. */
function pill(g: Pen, x: number, y: number, w: number, hgt: number): void {
  const r = Math.min(hgt / 2, w / 2);
  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y);
  g.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2);
  g.lineTo(x + r, y + hgt);
  g.arc(x + r, y + r, r, Math.PI / 2, (Math.PI * 3) / 2);
  g.closePath();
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
  const friendsKinds = LETTER_BIRDS.slice(0, LETTER_BIRDS_FOR_ALL).filter((k) => k !== own && k !== 'gold' && !violet(k));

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

  // ── canvases: the flight, the layer over the panels, the opening scene, and the buffers they are built in
  let H = 780;
  let BIRD_Y = 562;
  let WAIT_Y = 289;
  let S = 2;
  /** How many steps softer than the sharpest it is drawn. */
  let softer = 0;
  let cssW = W;
  let cssH = H;
  const pen = penOf(dom.canvas);
  const fxPen = penOf(dom.fx);
  const filmPen = penOf(dom.film);
  const shadow = sheet(W, H);
  const low = sheet(W, H);
  const birdBuf = sheet(300, 220);
  const grainPat = birdBuf.pen ? birdBuf.pen.createPattern(grainTile(), 'repeat') : null;
  let land: HTMLCanvasElement | null = null;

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
  let landY = 0;
  let speed = 40;
  let tilt = 0;
  let zoom = 1;
  let punch = 0;
  let hitStop = 0;
  let dusk = 0.1;
  let helpShown = false;
  let shake = 0;
  let glory = 0;
  let tailwind = 0;
  let finale = false;
  let slowmo = 0;
  let praise: { text: string; t: number } | null = null;
  let floaters: Floater[] = [];
  let motes: Mote[] = [];
  let wake: Wisp[] = [];
  let sleeves: Sleeve[] = [];
  let feathers: Feather[] = [];
  let confetti: Scrap[] = [];
  let glints: Array<{ x: number; y: number; vy: number; r: number; tw: number }> = [];
  let trail: Array<{ x: number; y: number; reach: number }> = [];
  let trailOn = 0;
  let writing: Array<{ x: number; y: number; at: number; r: number; ph: number }> = [];
  let writeT = 0;
  let count: { to: number; t: number } | null = null;
  let starIds: number[] = [];
  let lastInput: 'key' | 'pointer' = 'pointer';
  let starting = false;
  let troubleKind: FlightTrouble | null = null;
  let troubleRetry: (() => void) | null = null;
  let sunShown = -1;
  let floaterTo = { x: W / 2, y: 60 };
  const film = { t: -1, cued: false };

  const bird: Bird = {
    x: W / 2,
    y: 230,
    tx: W / 2,
    k: 0.86,
    scale: 1.3,
    climb: 0,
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
    inC: null,
    inHit: null,
    inRow: null,
    cut: null,
    cutW: 0,
    soon: false,
    emit: 0,
    pal: PALETTES.idle,
    taps: 0,
    tapAt: -9,
    dir: 1,
  };
  let flock: Friend[] = [];
  // the far layers of the view: low clouds deep in the haze, flocks far below, and veils of cloud rushing past
  const LOW = Array.from({ length: 7 }, (_, i) => ({ x: (i * 139 + 50) % W, y: i * 170 - 200, cloud: makeCloud(900 + i, 60 + (i % 3) * 26) }));
  const FAR = Array.from({ length: 2 }, (_, i) => ({ x: 80 + i * 220, y: 200 + i * 420, n: 5 + i * 2, ph: i * 2 }));
  const VEILS = Array.from({ length: 2 }, (_, i) => ({ x: i ? W - 10 : 10, y: -300 - i * 700, w: 230, seed: i }));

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
    film.t = -1;
    dom.film.classList.remove('is-on', 'is-clearing');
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
    motes = [];
    wake = [];
    sleeves = [];
    feathers = [];
    trail = [];
    bird.inC = null;
    bird.dash = 0;
    bird.queued = null;
    refreshDay();
    fresh = [];
    shake = 0;
    tailwind = 0;
    finale = false;
    slowmo = 0;
    praise = null;
    glints = [];
    confetti = [];
    writing = [];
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
      // the opening scene plays first; the first word is cued as it clears
      hudShown(false);
      bird.y = BIRD_Y;
      film.t = 0;
      film.cued = false;
      dom.film.classList.add('is-on');
      sound.coo();
    } else flightLater(next, 500);
  }

  function updateFilm(dt: number): void {
    if (film.t < 0) return;
    const t0 = film.t;
    const now = (film.t += dt);
    const past = (at: number): boolean => t0 < at && now >= at;
    if (past(0.6)) {
      sound.rush(1.1, 0.4);
      host.haptic('tap');
    }
    if (past(FILM_SKIP)) sound.rush(0.8, 0.3);
    if (now >= FILM_CUE && !film.cued) {
      film.cued = true;
      dom.film.classList.add('is-clearing');
      hudShown(true);
      next();
    }
    if (now >= FILM_END) {
      film.t = -1;
      dom.film.classList.remove('is-on', 'is-clearing');
      dom.film.style.opacity = '';
    }
  }

  function skipFilm(): void {
    if (film.t >= 0 && film.t < FILM_SKIP) {
      sound.wake();
      film.t = FILM_SKIP;
    }
  }

  function makeSpot(e: Entry, option: number, i: number, n: number, rtl: boolean, golden: boolean): Spot {
    const laneW = W / n;
    const cw = Math.min(laneW * (n === 4 ? 1.12 : 0.9), 176);
    const text = e.q.options[option] ?? '';
    const name = h('span', { class: 'kv-sr', text });
    if (e.q.optionsKurdish) kurdish(name, true);
    const button = h('button', { class: 'kv-choice', attrs: { type: 'button' } }, name);
    button.disabled = true;
    const spot: Spot = {
      option,
      text,
      x: laneW * ((rtl ? n - 1 - i : i) + 0.5),
      w: cw,
      cloud: makeCloud(101 + qi * 7 + i * 3 + (e.again ? 500 : 0), cw, cw * 0.62),
      golden,
      state: 'idle',
      tint: 0,
      grow: 0.5,
      fade: 0,
      label: 1,
      aim: 0,
      pulse: 0,
      button,
      fit: null,
      place: '',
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
      y: reduce ? WAIT_Y : -130,
      picked: false,
      judged: false,
      choice: null,
      aimed: null,
      clouds: [],
      outcome: null,
      pickedAt: 0,
      judgedAt: 0,
      leaving: false,
      rtl,
      ready: false,
      focusWanted: lastInput === 'key',
    };
    r.clouds = e.choices.map((option, i) => makeSpot(e, option, i, e.choices.length, rtl, golden));
    rows.push(r);
    row = r;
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
    bird.tx = c.x;
    bird.burst = 0.45;
    finale = qi === order.length - 1;
    dom.help.classList.remove('is-on');
    sound.swoosh();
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
    const [sx, sy] = SLOTS[slot] ?? [0, 0];
    const side = sx < 0 ? -1 : 1;
    const kind = friendsKinds[(config.bird + 1 + slot * 2) % Math.max(1, friendsKinds.length)] ?? 'grey';
    // with motion reduced a friend is simply there in its place, rather than flying in from the side
    flock.push({
      x: reduce ? bird.x + sx : side < 0 ? -90 : W + 90,
      y: reduce ? bird.y + sy : bird.y + 170,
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
      inC: null,
      inHit: null,
      inRow: null,
      cut: null,
      cutW: 0,
      soon: false,
      emit: 0,
      pal: PALETTES.idle,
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
      floaters.push({ x: c.x, y: BIRD_Y - 46, t: 0, value });
      for (let i = 0; i < (reduce ? 0 : 7 + value * 3); i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
        const v = 120 + Math.random() * 160;
        const y = reduce ? r.y : BIRD_Y - 10;
        motes.push({ x: c.x + (Math.random() - 0.5) * 30, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, delay: Math.random() * 0.12, r: 2.2 + Math.random() * 1.8, done: false });
      }
      sound.chime(combo - 1, c.golden);
      bird.queued = { kind: c.golden || finale ? 'loop' : combo >= 3 && combo % 3 === 0 ? 'double' : 'roll', dir: combo % 2 ? 1 : -1 };
      host.haptic(c.golden || finale ? 'golden' : 'right');
      // a word of praise at each step of the streak, and the golden cloud's tailwind
      const word: FlightTextKey | undefined = c.golden ? 'praiseGolden' : finale ? 'praiseFinish' : PRAISE[combo];
      if (word) praise = { text: t[word], t: 0 };
      if (c.golden) {
        stats.golden += 1;
        tailwind = 3.2;
        shake = 0.8;
      }
      if (finale) {
        shake = 0.6;
        burstConfetti(c.x, BIRD_Y - 20);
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
        }
      // a missed word comes back once, two words later while it is still fresh, with its clouds in a new order
      if (!out.done) {
        order.splice(Math.min(order.length, qi + 3), 0, { ...e, choices: shuffle(e.choices, 977 + qi), again: true, result: null, right: null });
      }
      stats.misses += 1;
      sound.miss();
      host.haptic('wrong');
      bird.wobble = 1;
      for (let i = 0; i < (reduce ? 0 : 5); i++) {
        feathers.push({
          x: bird.x + (Math.random() - 0.5) * 50,
          y: bird.y + (Math.random() - 0.5) * 20,
          vx: (Math.random() - 0.5) * 60,
          vy: 30 + Math.random() * 40,
          rot: Math.random() * 6,
          vr: (Math.random() - 0.5) * 5,
          life: 1,
          col: plume.wing,
        });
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
    if (every) skyWrite(t.perfect);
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

  // a flight without a miss is written across the sky in cloud, letter by letter as if by a plane
  function skyWrite(text: string): void {
    if (reduce) return;
    const cw = 340;
    const ch = 96;
    const { pen: g } = sheet(cw, ch);
    if (!g) return;
    g.font = `900 66px ${family}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.direction = config.dir;
    g.fillText(text, cw / 2, ch / 2 + 4, cw - 8);
    const d = g.getImageData(0, 0, cw, ch).data;
    const top = H * 0.16 - ch / 2;
    writing = [];
    for (let y = 2; y < ch; y += 5)
      for (let x = 2; x < cw; x += 5)
        if ((d[(y * cw + x) * 4 + 3] ?? 0) > 120) {
          const at = ((config.dir === 'rtl' ? cw - x : x) / cw) * 1.4;
          writing.push({ x: (W - cw) / 2 + x + (Math.random() - 0.5) * 1.5, y: top + y + (Math.random() - 0.5) * 1.5, at, r: 3 + Math.random() * 1.6, ph: Math.random() * 6 });
        }
    writeT = 0;
  }

  // the last word of a flight ends it in colour: the flock's own feathers and the app's green thrown wide
  function burstConfetti(x: number, y: number): void {
    if (reduce) return;
    const cols = [GREEN, '#ffffff', '#fff3e4', '#e8f4ff', plume.wing, ...flock.map((f) => f.plume.wing)];
    for (let i = 0; i < 34; i++) {
      const a = Math.random() * TAU;
      const v = 140 + Math.random() * 220;
      confetti.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v * 0.7 - 60,
        rot: Math.random() * 6,
        vr: (Math.random() - 0.5) * 14,
        life: 1,
        col: cols[i % cols.length] ?? '#ffffff',
        w: 3 + Math.random() * 3,
      });
    }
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
    if (bird.move || bird.inC) return;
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

  // ── a pigeon folds its wings shut just before a cloud and shoots through it, cutting a tunnel the width of its body;
  // smoke splashes where it goes in, swirls behind it, and where it comes out the cloud's edge is drawn out after it
  const ex2 = (f: Flier, c: Spot, r: Row): number => ((f.x - c.x) / (c.w * 0.48 * c.grow)) ** 2 + ((f.y - r.y) / (c.cloud.hgt * 0.56 * c.grow)) ** 2;
  const wisp = (w: Partial<Wisp> & Pick<Wisp, 'x' | 'y'>): void => {
    wake.push({ kind: 'puff', vx: 0, vy: 0, hold: 0, keep: 1, r: 4, grow: 0, life: 1, span: 0.4, a: 0.4, st: 1, hex: '#ffffff', side: 1, ang: 0, spin: 0, rad: 0, radGrow: 0, len: 0, ...w });
  };
  function cloudPal(c: Spot): Palette {
    if (c.state === 'idle') return c.golden ? PALETTES.golden : paletteAt('idle', 'dusk', dusk * 0.7);
    return paletteAt(c.golden ? 'golden' : 'idle', c.state, c.tint);
  }
  function pierce(dt: number): void {
    for (const f of [bird as Flier, ...flock]) {
      const k = f === bird ? bird.k : 0.66;
      const reach = wingReach(f.o, k);
      let hit: Spot | null = null;
      let hr: Row | null = null;
      let soon = false;
      for (const r of rows) {
        if (Math.abs(r.y - f.y) > 200) continue;
        for (const c of r.clouds) {
          if (c.fade < 0.5) continue;
          const e = ex2(f, c, r);
          if (e < 1.5) {
            hit = c;
            hr = r;
            break;
          }
          if (e < 3.4 && r.y < f.y) soon = true;
        }
        if (hit) break;
      }
      // the wings close just before the cloud, stay shut through it, and open again outside
      f.soon = soon;
      const shut = hit || soon ? 1 : 0;
      f.o.fold += (shut - f.o.fold) * Math.min(1, dt * (shut ? 16 : 9));
      if (hit && hr) {
        const cl = hit.cloud;
        const g = hit.grow;
        const lx = (f.x - hit.x) / g;
        const ly = (f.y - 14 * k - hr.y) / g;
        const width = Math.min(Math.max(reach * 0.6, 22 * k) * (f === bird ? 1 : 0.7), hit.w * 0.22) / g;
        const strength = f === bird ? 1 : 0.16;
        const core = ex2(f, hit, hr) < 0.7;
        f.pal = cloudPal(hit);
        if (f.inC !== cl) {
          if (f.inC) puffOut(f, k);
          f.inC = cl;
          f.inHit = hit;
          f.inRow = hr;
          f.cut = null;
          puffIn(f, k, reach);
        }
        f.cutW = width;
        // a step of tunnel every 5px of the path, so it stays even however long the frame; its walls waver like torn smoke
        const step = (cut: Cut): void => {
          const n = (cut.n += 1);
          const wave = Math.sin(n * 0.83 + cut.seed) * 0.5 + Math.sin(n * 0.37 + cut.seed * 2) * 0.5;
          carve(cl, cut.x + wave * width * 0.16, cut.y, width * (0.95 + 0.3 * wave), S, strength);
          // the wall facing the sun catches the light, the other stays in the cloud's shade
          if (f === bird && core && n % 2 === 0) {
            const side = n % 4 ? 1 : -1;
            const rr = width * (0.28 + Math.random() * 0.18);
            heap(cl, cut.x + side * (width * 0.5 + rr * 0.4), cut.y + (Math.random() - 0.5) * 6, rr, side > 0);
          }
        };
        if (!f.cut) {
          f.cut = { x: lx, y: ly, seed: Math.random() * 9, n: 0 };
          step(f.cut);
        }
        const cut = f.cut;
        let d = Math.hypot(lx - cut.x, ly - cut.y);
        while (d >= 5) {
          const s = 5 / d;
          cut.x += (lx - cut.x) * s;
          cut.y += (ly - cut.y) * s;
          step(cut);
          d -= 5;
        }
      } else if (f.inC) {
        f.inC = null;
        puffOut(f, k);
      }
      if (!hit || reduce) continue;
      // smoke swirling in behind the body, a thin curl off each side, and for the leader the air streaking past
      const pal = f.pal;
      f.emit += dt * 30;
      for (; f.emit >= 1; f.emit -= 1) {
        if (Math.random() < 0.4) {
          wisp({ x: f.x + (Math.random() - 0.5) * 12 * k, y: f.y + 22 * k, vx: (Math.random() - 0.5) * 50, hold: 0.1, keep: 0.05, r: 3 * k + 2, grow: 12, span: 0.35, a: 0.35, st: 1.2, hex: pal[2] });
        }
        for (const side of [-1, 1]) {
          wisp({
            kind: 'curl',
            side,
            x: f.x + side * 11 * k,
            y: f.y + 10 * k,
            vx: side * 14,
            hold: 0.15,
            keep: 0.2,
            r: 2 * k + 1.4,
            grow: 8,
            span: 0.5,
            a: 0.4,
            hex: pal[2],
            ang: clock * 14,
            spin: 5,
            rad: 1,
            radGrow: 14,
          });
        }
        if (f === bird) {
          for (const side of [-1, 1]) {
            if (Math.random() < 0.7) {
              wisp({ kind: 'line', x: f.x + side * (12 + Math.random() * 26) * k, y: f.y - (30 - Math.random() * 40) * k, len: 18 + Math.random() * 30, vy: 260, r: 0, span: 0.2, a: 0.7 });
            }
          }
        }
      }
    }
  }
  function puffIn(f: Flier, k: number, reach: number): void {
    if (f === bird) sound.rush(0.75, 0.3);
    startMove(f, 'corkscrew', f === bird ? 1 : -1);
    if (reduce) return;
    // the smoke the pigeon hits first splashes out past its wings
    for (let i = 0; i < 10; i++) {
      const side = i % 2 ? 1 : -1;
      wisp({
        x: f.x + side * reach * (0.2 + Math.random() * 0.5),
        y: f.y - 12 * k,
        vx: side * (40 + Math.random() * 100),
        vy: 10 + Math.random() * 50,
        r: 4 * k + 2,
        grow: 20,
        span: 0.45 + Math.random() * 0.2,
        a: 0.5,
        hex: f.pal[2],
      });
    }
  }
  function puffOut(f: Flier, k: number): void {
    f.burst = Math.max(f.burst, 0.4);
    if (f === bird) sound.rush(0.9, 0.42);
    if (reduce) return;
    // the leader draws the cloud's far side out after it into a hollow sleeve, the air hole running on through its middle
    if (f === bird && f.inHit && f.inRow) {
      const s: Sleeve = {
        c: f.inHit,
        r: f.inRow,
        x: f.cut ? f.cut.x : 0,
        y0: -f.inHit.cloud.hgt * 0.42,
        w: f.cutW || 18,
        len: 0,
        cut: 0,
        max: 36 + Math.random() * 14,
        relax: 0,
        t: 0,
        seed: Math.random() * 6,
        drift: (Math.random() - 0.5) * 2,
      };
      f.inHit.cloud.sleeves.push(s);
      sleeves.push(s);
      // bursting out of the right cloud the moment hangs for a beat, the air pops round the hole and the land rushes up
      wisp({ kind: 'ring', x: f.x, y: f.y + 6 * k, r: 8, grow: 150, span: 0.42, a: 0.55, st: 0.5 });
      if (f.inHit.state === 'right') {
        hitStop = 0.12;
        punch = 0.05;
      }
    }
  }

  // on the first panel the pigeon hovers just above it
  const toLogical = (px: number): number => (px / Math.max(1, dom.stage.clientHeight)) * H;
  const holdY = (): number => clamp(toLogical(dom.intro.offsetTop) - 118, 150, H * 0.52);

  /** Its name goes over it. On a short screen it keeps its room: first the name gives way, then the day's goals. */
  function makeRoom(): void {
    const name = Math.round((holdY() / H) * cssH - 80);
    const goalsEnd = dom.today.offsetTop + dom.today.offsetHeight;
    dom.birdName.style.top = `${name}px`;
    dom.birdName.classList.toggle('is-tight', name - dom.birdName.offsetHeight / 2 < goalsEnd + 6);
    dom.today.classList.toggle('is-tight', name + 36 < goalsEnd);
  }

  function stoneTarget(): { x: number; y: number } {
    const s = dom.stage.getBoundingClientRect();
    const li = dom.stones.children[clamp(qi, 0, Math.max(0, dom.stones.children.length - 1))];
    if (!li || s.width <= 0 || s.height <= 0) return { x: W / 2, y: 60 };
    const b = li.getBoundingClientRect();
    return { x: ((b.left + b.width / 2 - s.left) / s.width) * W, y: ((b.top + b.height / 2 - s.top) / s.height) * H };
  }

  // ── each frame
  function update(dt: number): void {
    clock += dt;
    const swooping = mode === 'play' && !!row && row.picked && !row.judged;
    const holding = swooping && !!row && !row.outcome && row.y >= BIRD_Y - 6;
    const inCloud = !!bird.inC || bird.soon;
    // the dash: once the wings are shut the pigeon shoots through the cloud, and eases off once out of it
    bird.dash += ((mode === 'play' && inCloud ? 1 : 0) - bird.dash) * Math.min(1, dt * (inCloud ? 10 : 2.5));
    const cruise = mode !== 'play' ? 40 : !row || row.judged ? 170 : row.picked ? 400 : 24;
    const target = reduce ? 0 : holding ? 170 : mix(cruise, 660, bird.dash);
    speed += (target - speed) * Math.min(1, dt * (bird.dash > 0.5 ? 9 : swooping ? 2.4 : 3));
    landY = (landY + speed * 0.3 * dt) % TILE;
    for (const l of LOW) {
      l.y += speed * 0.55 * dt;
      if (l.y > H + 120) {
        l.y -= H + 360 + Math.random() * 200;
        l.x = 20 + Math.random() * (W - 40);
      }
    }
    if (!reduce) {
      for (const f of FAR) {
        f.y += (speed * 0.36 - 12) * dt;
        f.x += 6 * dt;
        if (f.y > H + 80) {
          f.y = -80 - Math.random() * 300;
          f.x = 40 + Math.random() * (W - 160);
        }
      }
      for (const v of VEILS) {
        v.y += speed * 1.7 * dt;
        if (v.y - H > 260) {
          v.y = -400 - Math.random() * 900;
          v.x = Math.random() < 0.5 ? 0 : W;
        }
      }
    }

    // the pigeon steers toward the finger, banks into the turn, beats its wings, and tucks them to dive into a cloud
    updateFilm(dt);
    if (mode === 'intro') makeRoom();
    bird.scale += ((mode === 'intro' ? 1.4 : 1) - bird.scale) * Math.min(1, dt * 2.4);
    if (mode === 'result') bird.tx = W / 2 + (reduce ? 0 : Math.sin(clock * 0.3) * 70);
    else if (mode === 'intro' || mode === 'loading') bird.tx = W / 2;
    bird.x += (bird.tx - bird.x) * Math.min(1, dt * (row?.picked ? 5 : mode === 'play' ? 3.4 : mode === 'intro' ? 2 : 0.8));
    const hover = mode === 'play' ? BIRD_Y - 16 * bird.dash : mode === 'intro' ? holdY() + (reduce ? 0 : Math.sin(clock * 1.7) * 4) : H * 0.27;
    bird.y += (hover - bird.y) * Math.min(1, dt * (bird.dash > 0.05 ? 6 : 2.2));
    bird.wobble = Math.max(0, bird.wobble - dt * 1.4);
    const bankTo = clamp((bird.tx - bird.x) / 42, -1, 1) + bird.wobble * Math.sin(clock * 17) * 0.7;
    bird.o.bank += (bankTo - bird.o.bank) * Math.min(1, dt * 6);
    tilt += ((reduce ? 0 : -bird.o.bank * 0.025) - tilt) * Math.min(1, dt * 3);
    const near = swooping && !!row && row.y > BIRD_Y - 170;
    bird.o.tuck += ((near ? 1 : 0) - bird.o.tuck) * Math.min(1, dt * 7);
    bird.climb += ((near ? 1 : 0) - bird.climb) * Math.min(1, dt * 4);
    zoom += ((reduce ? 1 : (swooping ? 1.035 : 1) + slowmo * 0.05) - zoom) * Math.min(1, dt * 2);
    punch *= Math.pow(0.02, dt);
    shake = Math.max(0, shake - dt * 5);
    // the last word's cloud comes on slowly, so the finish can be savoured
    const savour = finale && !!row && row.picked && !row.judged && row.y > BIRD_Y - 170 && !reduce;
    slowmo += ((savour ? 1 : 0) - slowmo) * Math.min(1, dt * 6);
    // five in a row and the sun throws a ring of light round the pigeon's shadow on the land
    glory += ((mode === 'play' && combo >= 5 ? 1 : 0) - glory) * Math.min(1, dt * (combo >= 5 ? 1.5 : 3));
    tailwind = Math.max(0, tailwind - dt);
    if (tailwind > 0 && !reduce) {
      for (let i = 0; i < 2; i++) {
        if (Math.random() < dt * 30) glints.push({ x: Math.random() * W, y: -10, vy: 520 + Math.random() * 320, r: 1.6 + Math.random() * 2.2, tw: Math.random() * 6 });
      }
    }
    for (const p of glints) p.y += p.vy * dt;
    glints = glints.filter((p) => p.y < H + 12);
    for (const p of confetti) {
      p.x += p.vx * dt;
      p.y += (p.vy + speed * 0.5) * dt;
      p.vx *= Math.pow(0.2, dt);
      p.vy *= Math.pow(0.2, dt);
      p.rot += p.vr * dt;
      p.life -= dt * 0.5;
    }
    confetti = confetti.filter((p) => p.life > 0);
    if (praise) {
      praise.t += dt;
      if (praise.t > 1.3) praise = null;
    }
    writeT += dt;
    bird.burst = Math.max(0, bird.burst - dt);
    bird.o.time = clock;
    const beat = bird.burst > 0 || (swooping && !near) || (!near && clock % 3.6 < 1.2);
    flap(bird.o, dt, bird.o.fold < 0.3 && beat, reduce ? 5 : bird.burst > 0 || swooping ? 11 : 7.5);

    if (bird.queued && !bird.inC && !bird.soon && !bird.move) {
      teamMove(bird.queued.kind, bird.queued.dir);
      bird.queued = null;
    }
    if (mode === 'intro' && !bird.move && clock > bird.idleAt) {
      if (!reduce) teamMove(Math.random() < 0.35 ? 'loop' : 'roll', Math.random() < 0.5 ? -1 : 1);
      bird.idleAt = clock + 5 + Math.random() * 4;
    }
    runMove(bird, dt);

    // the flock: friends fly in from the side to their place in the V, and one peels away after a miss
    for (const c of flock) {
      c.burst = Math.max(0, c.burst - dt);
      c.o.time = clock + c.off;
      const [sx, sy] = SLOTS[c.slot] ?? [0, 0];
      let tx: number;
      let ty: number;
      if (c.state === 'leave') {
        tx = c.x + (sx < 0 ? -1 : 1) * 260;
        ty = c.y + 220;
      } else {
        tx = bird.x + sx;
        ty = bird.y + sy;
        if (c.state === 'join' && Math.hypot(tx - c.x, ty - c.y) < 8) c.state = 'fly';
      }
      const k = Math.min(1, dt * (c.state === 'join' ? 1.8 : 2.6));
      const vx = (tx - c.x) * k;
      c.x += vx;
      c.y += (ty - c.y) * k;
      c.o.bank += (clamp(dt > 0 ? vx / dt / 160 : 0, -1, 1) - c.o.bank) * Math.min(1, dt * 5);
      c.o.tuck = bird.o.tuck;
      if (c.pending && clock >= c.pending.at) {
        startMove(c, c.pending.kind, c.pending.dir);
        c.pending = null;
      }
      runMove(c, dt);
      const friendBeat = c.burst > 0 || (swooping && !near) || (!near && (clock + c.off) % 3.6 < 1.2);
      flap(c.o, dt, c.o.fold < 0.3 && friendBeat, c.burst > 0 ? 10 : 7.5);
    }
    flock = flock.filter((c) => !(c.state === 'leave' && (c.x < -140 || c.x > W + 140 || c.y > H + 140)));

    // the clouds of each row gather as they arrive, wait ahead, then rush past as the pigeon dives in
    for (const r of rows) {
      if (!reduce) {
        if (r === row && !r.picked) r.y += (WAIT_Y - r.y) * Math.min(1, dt * 1.6);
        else r.y += (r === row ? speed : Math.max(speed, 170)) * dt;
      }
      if (r === row && !r.picked) r.aimed = laneAt(r, bird.x);
      const passed = r.judged && r.y > BIRD_Y + 30;
      for (const c of r.clouds) {
        const aimed = r === row && !r.picked && r.aimed === c;
        if (r === row && !r.picked) c.fade = Math.min(1, c.fade + dt * 1.4);
        else if (r.leaving) c.fade = Math.max(0, c.fade - dt * 2.5);
        c.aim += ((aimed ? 1 : 0) - c.aim) * Math.min(1, dt * 8);
        const growTo = c.state === 'wrong' ? 0.96 : c.state === 'right' ? 1.08 + c.pulse * 0.08 : 1 + c.aim * 0.05;
        c.grow += (growTo * (r === row && !r.picked ? mix(0.6, 1, c.fade) : 1) - c.grow) * Math.min(1, dt * 4);
        c.pulse = Math.max(0, c.pulse - dt * 0.7);
        if (c.state !== 'idle') c.tint = Math.min(1, c.tint + dt * 2.6);
        const labelTo = (c === r.choice && !reduce && r.y > BIRD_Y - 110) ? 0 : r.judged && c.state !== 'right' && c !== r.choice ? 0.4 : 1;
        c.label += (labelTo - c.label) * Math.min(1, dt * 8);
        if (Math.abs(r.y - BIRD_Y) > 220) continue;
        // smoke near a wing bulges aside and is dragged a little along the line of flight
        const fliers: Array<readonly [number, number, number]> = [
          [bird.x, bird.y, wingReach(bird.o, bird.k) * 0.55],
          ...flock.map((f) => [f.x, f.y, wingReach(f.o, 0.66) * 0.55] as const),
        ];
        for (const p of c.cloud.puffs) {
          const px = c.x + p.hx * c.grow + p.dx;
          const py = r.y + p.hy * c.grow + p.dy;
          for (const [bx, by, reach] of fliers) {
            const ddx = px - bx;
            const ddy = (py - by) * 1.4;
            const dist = Math.hypot(ddx, ddy);
            if (dist < reach + p.r * 0.3) {
              const f = 1 - dist / (reach + p.r * 0.3);
              p.vx += Math.sign(ddx || Math.sin(p.ph)) * f * 130 * dt;
              p.vy -= f * 90 * dt;
              p.a = Math.max(0.85, p.a - f * dt * 0.6);
              p.s = Math.min(1.08, p.s + f * dt * 0.4);
            }
          }
          if (c === r.choice && passed) {
            p.a = Math.max(0, p.a - dt * 0.07);
            p.vx += Math.sign(p.hx || 1) * 5 * dt;
          }
          const damp = Math.pow(0.08, dt);
          p.vx *= damp;
          p.vy *= damp;
          p.dx += p.vx * dt;
          p.dy += p.vy * dt;
        }
      }
    }
    // the host's word on a try is waited for at the cloud; with motion reduced the clouds fade instead of rushing past
    if (mode === 'play' && row && row.picked && !row.judged) {
      if (reduce) {
        if (row.outcome && clock - row.pickedAt > 0.35) judge(row, row.outcome);
      } else if (row.y >= BIRD_Y - 6) {
        if (row.outcome) judge(row, row.outcome);
        else row.y = BIRD_Y - 6;
      }
    }
    if (mode === 'play' && row && row.judged && (reduce ? clock - row.judgedAt > 1.6 : row.y > BIRD_Y + 170)) {
      if (reduce) row.leaving = true;
      next();
    }
    rows = rows.filter((r) => (reduce ? !(r.leaving && (r.clouds[0]?.fade ?? 0) <= 0) : r.y < H + 260));

    pierce(dt);
    for (const w of wake) {
      w.hold *= Math.pow(w.keep, dt);
      w.x += w.vx * dt;
      w.y += (w.vy + speed * (1 - w.hold)) * dt;
      w.vx *= Math.pow(0.15, dt);
      w.vy *= Math.pow(0.15, dt);
      w.r += w.grow * dt;
      w.life -= dt / w.span;
      if (w.kind === 'curl') {
        w.ang += w.spin * dt;
        w.rad += w.radGrow * dt;
      }
    }
    wake = wake.filter((w) => w.life > 0);
    for (const s of sleeves) {
      s.t += dt;
      if (s.t < 0.45) {
        const base = s.r.y + s.y0 * s.c.grow;
        const want = (base - (bird.y + 34 * bird.k)) / s.c.grow;
        s.len = Math.max(s.len, Math.min(s.max, want));
      } else s.relax = Math.min(1, s.relax + dt * 0.7);
      while (s.cut + 5 <= s.len * 0.75) {
        s.cut += 5;
        carve(s.c.cloud, s.x, s.y0 - s.cut, s.w * (0.78 - 0.5 * (s.cut / s.max)), S, 1);
      }
    }
    sleeves = sleeves.filter((s) => s.t < 2.5);
    for (const f of feathers) {
      f.x += f.vx * dt;
      f.y += (f.vy + speed * 0.6) * dt;
      f.vx *= Math.pow(0.5, dt);
      f.rot += f.vr * dt;
      f.life -= dt * 0.45;
    }
    feathers = feathers.filter((f) => f.life > 0);

    // a streak of three or more leaves trails of light from the wing tips
    trailOn += ((mode === 'play' && !reduce && (combo >= 3 || tailwind > 0) ? 1 : 0) - trailOn) * Math.min(1, dt * 3);
    for (const p of trail) p.y += Math.max(speed, 60) * dt;
    trail.unshift({ x: bird.x, y: bird.y + 4, reach: wingReach(bird.o, bird.k) * 0.92 });
    trail = trail.filter((p) => p.y < H + 10).slice(0, 34);

    // what is earned flies up to the stone of the word it was earned on
    if (floaters.length || motes.length) {
      const to = stoneTarget();
      for (const f of floaters) f.t += dt / 0.9;
      floaters = floaters.filter((f) => f.t < 1.05);
      for (const m of motes) {
        m.t += dt;
        if (m.t < m.delay) continue;
        if (m.t < 0.35) {
          m.vx *= Math.pow(0.1, dt);
          m.vy *= Math.pow(0.1, dt);
        } else {
          const dx = to.x - m.x;
          const dy = to.y - m.y;
          const d = Math.hypot(dx, dy) || 1;
          const pull = 2400 * Math.min(1, (m.t - 0.35) * 2);
          m.vx += (dx / d) * pull * dt;
          m.vy += (dy / d) * pull * dt;
          m.vx *= Math.pow(0.25, dt);
          m.vy *= Math.pow(0.25, dt);
          if (d < 14) m.done = true;
        }
        m.x += m.vx * dt;
        m.y += m.vy * dt;
      }
      motes = motes.filter((m) => !m.done && m.t < 2.5);
      floaterTo = to;
    }
    if (count) {
      count.t += dt / 0.9;
      const e = 1 - Math.pow(1 - Math.min(1, count.t), 3);
      dom.points.textContent = num(Math.round(count.to * e));
      if (count.t >= 1) count = null;
    }
    // a flight runs from morning light into the warmth of late afternoon, and ends in it
    const day = mode === 'play' ? clamp01(Math.max(0, qi) / Math.max(1, order.length - 1)) : mode === 'result' ? 1 : 0.1;
    dusk += (day - dusk) * Math.min(1, dt * 0.6);
    const sun = Math.round((0.55 + 0.45 * dusk) * 100) / 100;
    if (sun !== sunShown) {
      sunShown = sun;
      dom.sun.style.opacity = String(sun);
    }
  }

  /** Lays each cloud's button over the cloud, and lets it be pressed once the cloud has come in. */
  function placeButtons(): void {
    const r = row;
    if (!r) return;
    const ready = mode === 'play' && !r.picked && (r.clouds[0]?.fade ?? 0) >= 0.5;
    if (ready !== r.ready) {
      r.ready = ready;
      for (const c of r.clouds) c.button.disabled = !ready;
    }
    const sx = cssW / W;
    const sy = cssH / H;
    for (const c of r.clouds) {
      const w = Math.round(c.w * c.grow * sx);
      const hh = Math.round(c.cloud.hgt * 1.24 * c.grow * sy);
      const x = Math.round(c.x * sx - w / 2);
      const y = Math.round(r.y * sy - hh / 2);
      const place = `${x},${y},${w},${hh}`;
      if (place === c.place) continue;
      c.place = place;
      c.button.style.width = `${w}px`;
      c.button.style.height = `${hh}px`;
      c.button.style.transform = `translate(${x}px, ${y}px)`;
    }
    if (ready && r.focusWanted) {
      r.focusWanted = false;
      laneAt(r, bird.tx)?.button.focus({ preventScroll: true });
    }
  }

  // ── painting
  // a pigeon is painted into its own buffer first, so the paper grain can be laid over it alone and it can glow
  function drawBird(g: Pen, b: Flier, k: number, p: Tones, glow: boolean): void {
    const bg = birdBuf.pen;
    if (!bg) return;
    bg.setTransform(S, 0, 0, S, 0, 0);
    bg.clearRect(0, 0, 300, 220);
    drawPigeon(bg, 150, 104, b.o, p, k);
    if (grainPat) {
      bg.globalCompositeOperation = 'source-atop';
      bg.globalAlpha = 0.09;
      bg.fillStyle = grainPat;
      bg.fillRect(0, 0, 300, 220);
      bg.globalCompositeOperation = 'source-over';
      bg.globalAlpha = 1;
    }
    if (glow) {
      g.save();
      g.shadowColor = 'rgba(255, 255, 255, 0.6)';
      g.shadowBlur = 16 * S;
    }
    g.drawImage(birdBuf.canvas, b.x + b.sway - 150, b.y + b.surge - 104, 300, 220);
    if (glow) g.restore();
  }
  function farBird(g: Pen, x: number, y: number, ph: number): void {
    const lift = Math.sin(ph) * 1.6;
    g.beginPath();
    g.moveTo(x - 4.2, y - lift);
    g.quadraticCurveTo(x - 2, y - 2.2, x, y);
    g.quadraticCurveTo(x + 2, y - 2.2, x + 4.2, y - lift);
    g.stroke();
  }
  /** A label's size and lines: as large as fits the cloud, and on two lines when one will not do. */
  function fitLabel(g: Pen, c: Spot): { size: number; lines: string[]; width: number } {
    const max = c.w * 0.86;
    for (let size = 17; size >= 13; size--) {
      g.font = `750 ${size}px ${family}`;
      const width = g.measureText(c.text).width;
      if (width <= max) return { size, lines: [c.text], width };
    }
    const words = c.text.split(/\s+/);
    if (words.length > 1) {
      let best: string[] = [c.text];
      let bestW = Infinity;
      g.font = `750 14px ${family}`;
      for (let i = 1; i < words.length; i++) {
        const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
        const width = Math.max(...lines.map((l) => g.measureText(l).width));
        if (width < bestW) {
          best = lines;
          bestW = width;
        }
      }
      const size = bestW <= max ? 14 : Math.max(11, Math.floor((14 * max) / bestW));
      return { size, lines: best, width: (bestW * size) / 14 };
    }
    g.font = `750 13px ${family}`;
    return { size: 13, lines: [c.text], width: g.measureText(c.text).width };
  }

  function render(): void {
    const g = pen;
    if (!g) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, dom.canvas.width, dom.canvas.height);
    const sh = reduce ? 0 : shake * shake * 4;
    g.setTransform(S, 0, 0, S, Math.sin(clock * 83) * sh * S, Math.cos(clock * 71) * sh * 0.7 * S);
    // the land, the haze of height and the shadows of everything above it, all leaning a little into each turn
    g.save();
    g.translate(W / 2, H * 0.6);
    g.rotate(tilt);
    g.scale(1.07 * (zoom + punch), 1.07 * (zoom + punch));
    g.translate(-W / 2, -H * 0.6);
    if (land) for (let y = landY - TILE; y < H + 40; y += TILE) g.drawImage(land, 0, y, W, TILE);
    else {
      g.fillStyle = LAND;
      g.fillRect(-40, -40, W + 80, H + 80);
    }
    const warm = dusk;
    const shx = 46 + 30 * warm;
    const shy = 78 - 6 * warm;
    const lean = 1 + 0.45 * warm;
    const haze = g.createLinearGradient(0, 0, 0, H);
    haze.addColorStop(0, `rgba(${(196 + 30 * warm) | 0}, ${(222 - 6 * warm) | 0}, ${(238 - 40 * warm) | 0}, 0.36)`);
    haze.addColorStop(1, 'rgba(196, 222, 238, 0.1)');
    g.fillStyle = haze;
    g.fillRect(-40, -40, W + 80, H + 80);
    const sp = shadow.pen;
    if (sp) {
      sp.setTransform(1, 0, 0, 1, 0, 0);
      sp.clearRect(0, 0, shadow.canvas.width, shadow.canvas.height);
      // At half the sharpness: they are soft, and laid down thin.
      sp.setTransform(S / 2, 0, 0, S / 2, 0, 0);
      for (const l of LOW) stampShadow(sp, l.cloud, l.x + 20, l.y + 32, 1);
      for (const r of rows) {
        for (const c of r.clouds) {
          sp.globalAlpha = c.fade;
          stampShadow(sp, c.cloud, c.x + shx, r.y + shy, c.grow, 1.02);
        }
      }
      sp.globalAlpha = 0.9;
      for (const r of rows) for (const c of r.clouds) pierceShadow(sp, c.cloud, c.x + shx, r.y + shy, c.grow * 1.02);
      sp.globalAlpha = 1;
      g.globalAlpha = 0.24;
      g.drawImage(shadow.canvas, 0, 0, W, H);
      g.globalAlpha = 1;
    }
    // the birds' own shadows are crisper and darker, cast together so their overlaps do not darken
    const lp = low.pen;
    const gx = bird.x + bird.sway + 44 * lean * (1 + bird.lift * 2);
    const gy = bird.y + bird.surge + 72 * (1 + bird.lift * 2);
    if (lp) {
      lp.setTransform(1, 0, 0, 1, 0, 0);
      lp.clearRect(0, 0, low.canvas.width, low.canvas.height);
      lp.setTransform(S, 0, 0, S, 0, 0);
      for (const c of flock) {
        drawPigeon(lp, c.x + c.sway + 40 * lean * (1 + c.lift * 2), c.y + c.surge + 66 * (1 + c.lift * 2), c.o, c.plume, 0.6 * (1 - c.lift * 0.3), SHADE);
      }
      drawPigeon(lp, gx, gy, bird.o, plume, bird.k * bird.scale * 0.92 * (1 - bird.lift * 0.3), SHADE);
      g.globalAlpha = 0.3;
      g.drawImage(low.canvas, 0, 0, W, H);
      g.globalAlpha = 1;
    }
    if (glory > 0.01) {
      // a glory: soft rings of sky, leaf and warm light round the pigeon's shadow
      const R = 58 + Math.sin(clock * 1.7) * 2;
      const ring = g.createRadialGradient(gx, gy, 0, gx, gy, R);
      ring.addColorStop(0, 'rgba(255, 252, 244, 0.55)');
      ring.addColorStop(0.3, 'rgba(255, 252, 244, 0)');
      ring.addColorStop(0.58, 'rgba(120, 200, 235, 0)');
      ring.addColorStop(0.68, 'rgba(120, 200, 235, 0.5)');
      ring.addColorStop(0.79, 'rgba(110, 215, 150, 0.5)');
      ring.addColorStop(0.9, 'rgba(255, 228, 214, 0.45)');
      ring.addColorStop(1, 'rgba(255, 228, 214, 0)');
      g.globalCompositeOperation = 'screen';
      g.globalAlpha = 0.6 * glory;
      g.fillStyle = ring;
      g.beginPath();
      g.arc(gx, gy, R, 0, TAU);
      g.fill();
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    }
    g.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    g.lineWidth = 1.1;
    g.lineCap = 'round';
    for (const f of FAR) {
      for (let i = 0; i < f.n; i++) {
        const side = i % 2 ? 1 : -1;
        const rank = Math.ceil(i / 2);
        farBird(g, f.x + side * rank * 9, f.y + rank * 7, (reduce ? 0 : clock * 7) + i * 0.9 + f.ph);
      }
    }
    // the low clouds sit deep in the haze, so they are painted together and laid down thin
    if (lp) {
      lp.setTransform(1, 0, 0, 1, 0, 0);
      lp.clearRect(0, 0, low.canvas.width, low.canvas.height);
      lp.setTransform(S, 0, 0, S, 0, 0);
      for (const l of LOW) paintCloud(lp, l.cloud, l.x, l.y, PALETTES.low, 1, clock, 0.6);
      g.globalAlpha = 0.62;
      g.drawImage(low.canvas, 0, 0, W, H);
      g.globalAlpha = 1;
    }
    if (warm > 0.15) {
      const glow = g.createRadialGradient(0, 0, 0, 0, 0, H * 1.1);
      glow.addColorStop(0, `rgba(255, 170, 120, ${0.42 * (warm - 0.15)})`);
      glow.addColorStop(1, `rgba(255, 150, 110, ${0.16 * (warm - 0.15)})`);
      g.globalCompositeOperation = 'soft-light';
      g.fillStyle = glow;
      g.fillRect(-40, -40, W + 80, H + 80);
      g.globalCompositeOperation = 'source-over';
    }
    g.restore();

    // the line of flight to the cloud ahead
    const lead = row?.clouds[0];
    if (mode === 'play' && row && !row.picked && row.aimed && lead && lead.fade > 0.4) {
      const a = row.aimed;
      const x0 = bird.x;
      const y0 = bird.y - 44;
      const x1 = a.x;
      const y1 = row.y + a.cloud.hgt * 0.36;
      const cy = (y0 + y1) / 2;
      const len = Math.hypot(x1 - x0, y1 - y0) || 1;
      const n = Math.floor(len / 13);
      const off = reduce ? 0 : ((clock * 26) % 13) / len;
      g.fillStyle = `rgba(255, 255, 255, ${0.8 * clamp01((lead.fade - 0.4) * 2)})`;
      for (let i = 0; i < n; i++) {
        const u0 = clamp01(i / n + off);
        const u = 1 - u0;
        const x = u * u * x0 + 2 * u * u0 * x0 + u0 * u0 * x1;
        const y = u * u * y0 + 2 * u * u0 * cy + u0 * u0 * y1;
        g.beginPath();
        g.arc(x, y, 1.4 + 1.2 * Math.sin(u0 * Math.PI), 0, TAU);
        g.fill();
      }
    }
    if (trailOn > 0.02) {
      g.lineCap = 'round';
      for (const side of [-1, 1]) {
        for (let i = 1; i < trail.length; i++) {
          const a = trail[i - 1];
          const b = trail[i];
          if (!a || !b) continue;
          const f = 1 - i / trail.length;
          g.strokeStyle = tailwind > 0 ? `rgba(255, 246, 236, ${0.9 * trailOn * f * f})` : `rgba(255, 255, 255, ${0.7 * trailOn * f * f})`;
          g.lineWidth = (tailwind > 0 ? 1 : 0.6) + 1.8 * f;
          g.beginPath();
          g.moveTo(a.x + side * a.reach, a.y);
          g.lineTo(b.x + side * b.reach, b.y);
          g.stroke();
        }
      }
    }
    for (const c of flock) drawBird(g, c, 0.66 * (1 + c.lift), c.plume, false);
    drawBird(g, bird, bird.k * bird.scale * (1 + bird.climb * 0.07 + bird.dash * 0.03 + bird.lift), plume, true);
    // clouds are drawn over the birds, so a bird inside one is seen only where its smoke has parted
    for (const r of rows) {
      for (const c of r.clouds) {
        if (c.fade <= 0.01) continue;
        const sun = c.golden ? 1 - c.tint : 0;
        drawCloud(g, c.cloud, c.x, r.y, cloudPal(c), c.grow, c.fade, clock, S, sun);
      }
    }
    g.lineCap = 'round';
    for (const w of wake) {
      if (w.kind === 'ring') {
        g.globalAlpha = w.a * w.life * w.life;
        g.strokeStyle = '#ffffff';
        g.lineWidth = 0.6 + 2.4 * w.life;
        g.beginPath();
        g.ellipse(w.x, w.y, w.r, w.r * w.st, 0, 0, TAU);
        g.stroke();
        continue;
      }
      if (w.kind === 'line') {
        g.globalAlpha = w.a * w.life;
        g.strokeStyle = '#f4f8fc';
        g.lineWidth = 1.1;
        g.beginPath();
        g.moveTo(w.x, w.y);
        g.lineTo(w.x, w.y - w.len);
        g.stroke();
        continue;
      }
      let x = w.x;
      let y = w.y;
      if (w.kind === 'curl') {
        x += Math.cos(w.ang) * w.rad * w.side;
        y += Math.sin(w.ang) * w.rad * 0.4;
      }
      g.globalAlpha = w.a * Math.pow(w.life, 1.4);
      g.drawImage(puffSprite(w.hex, true), x - w.r, y - w.r * w.st, w.r * 2, w.r * 2 * w.st);
    }
    g.globalAlpha = 1;
    for (const f of feathers) {
      g.save();
      g.translate(f.x, f.y);
      g.rotate(f.rot);
      g.globalAlpha = Math.min(1, f.life * 1.5);
      g.fillStyle = f.col;
      g.beginPath();
      g.ellipse(0, 0, 5.5, 2, 0, 0, TAU);
      g.fill();
      g.strokeStyle = 'rgba(40, 40, 60, 0.35)';
      g.lineWidth = 0.6;
      g.beginPath();
      g.moveTo(-6.5, 0);
      g.lineTo(5, 0);
      g.stroke();
      g.restore();
    }
    for (const p of confetti) {
      const sc = 0.5 + 0.5 * p.life;
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.rot);
      g.scale(sc, sc * Math.abs(Math.cos(p.rot * 1.7)) + 0.2);
      g.globalAlpha = Math.min(1, p.life * 2);
      g.fillStyle = p.col;
      g.fillRect(-p.w / 2, -2, p.w, 4);
      g.restore();
    }
    g.globalAlpha = 1;
    if (writing.length) {
      const soft = puffSprite('#ffffff', true);
      const fade = clamp01(1 - (writeT - 6) / 2.5);
      for (const p of writing) {
        const tt = writeT - p.at;
        if (tt < 0) continue;
        const r = p.r * (1 + tt * 0.06);
        g.globalAlpha = 0.9 * Math.min(1, tt * 5) * fade;
        g.drawImage(soft, p.x + tt * 2.5 + Math.sin(tt * 0.8 + p.ph) * 1.2 - r, p.y - r, r * 2, r * 2);
      }
      if (fade <= 0) writing = [];
    }
    for (const p of glints) {
      const r = p.r * (0.7 + 0.3 * Math.sin(clock * 20 + p.tw));
      g.globalAlpha = 0.85;
      g.fillStyle = '#fff8ee';
      g.beginPath();
      g.moveTo(p.x, p.y - r * 3);
      g.lineTo(p.x + r * 0.6, p.y);
      g.lineTo(p.x, p.y + r * 3);
      g.lineTo(p.x - r * 0.6, p.y);
      g.closePath();
      g.fill();
    }
    g.globalAlpha = 1;
    // the words on the clouds; the one ahead sits in a white pill
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const r of rows) {
      g.direction = r.rtl ? 'rtl' : 'ltr';
      for (const c of r.clouds) {
        const a = c.fade * c.label;
        if (a < 0.02) continue;
        const fit = c.fit ?? (c.fit = fitLabel(g, c));
        const lineH = fit.size * 1.15;
        const y = r.y + (r === row && !r.picked && !reduce ? Math.sin(clock * 1.3 + c.x) * 1.5 : 0) - 2;
        g.font = `750 ${fit.size}px ${family}`;
        g.globalAlpha = a;
        if (c.aim > 0.02) {
          const pw = fit.width + 30;
          const ph = 34 + lineH * (fit.lines.length - 1);
          g.save();
          g.globalAlpha = a * c.aim;
          g.shadowColor = 'rgba(40, 60, 90, 0.28)';
          g.shadowBlur = 10 * S;
          g.shadowOffsetY = 3 * S;
          g.fillStyle = '#ffffff';
          pill(g, c.x - pw / 2, y - ph / 2, pw, ph);
          g.fill();
          g.restore();
        }
        g.fillStyle = c.state === 'wrong' ? '#4a4d60' : '#1f2d38';
        fit.lines.forEach((line, i) => g.fillText(line, c.x, y + (i - (fit.lines.length - 1) / 2) * lineH));
      }
    }
    g.direction = 'inherit';
    g.globalAlpha = 1;
    // veils of cloud rushing past above everything, at the edges of the view
    if (!reduce) {
      const white = puffSprite('#ffffff');
      for (const v of VEILS) {
        for (let i = 0; i < 6; i++) {
          const r = v.w * (0.35 + (i % 3) * 0.12);
          g.globalAlpha = 0.14;
          g.drawImage(white, v.x + Math.sin(i * 2.1 + v.seed) * 60 - r, v.y + i * 50 - r, r * 2, r * 2);
        }
      }
      g.globalAlpha = 1;
    }
  }

  // what is earned and the praise for it are drawn on the layer over the panels, which is left alone while it is bare
  let overBare = true;
  function renderOver(): void {
    const g = fxPen;
    if (!g) return;
    const nothing = !motes.length && !praise && !floaters.length;
    if (nothing && overBare) return;
    overBare = nothing;
    g.setTransform(S, 0, 0, S, 0, 0);
    g.clearRect(0, 0, W, H);
    for (const m of motes) {
      if (m.t < m.delay) continue;
      g.fillStyle = '#fffaf0';
      g.globalAlpha = 0.95;
      g.beginPath();
      g.moveTo(m.x, m.y - m.r * 1.7);
      g.lineTo(m.x + m.r, m.y);
      g.lineTo(m.x, m.y + m.r * 1.7);
      g.lineTo(m.x - m.r, m.y);
      g.closePath();
      g.fill();
    }
    g.globalAlpha = 1;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.direction = config.dir;
    if (praise) {
      const pt = praise.t;
      const pop = reduce ? 1 : pt < 0.25 ? 0.6 + 0.55 * Math.sin((pt / 0.25) * Math.PI * 0.75) : 1;
      const a = pt < 1 ? 1 : 1 - (pt - 1) / 0.3;
      g.save();
      g.translate(W / 2, BIRD_Y - 150 - (reduce ? 0 : pt * 16));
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
      const ft = Math.min(1, f.t);
      const e = 1 - Math.pow(1 - ft, 3);
      const x = f.x + (floaterTo.x - f.x) * e;
      const y = f.y + (floaterTo.y - f.y) * e - Math.sin(ft * Math.PI) * 60 * (1 - ft);
      const size = 26 - 8 * e;
      const text = figure(`+${num(f.value)}`);
      g.globalAlpha = ft < 0.85 ? 1 : (1 - ft) / 0.15;
      g.font = `800 ${size}px ${family}`;
      g.lineWidth = 4;
      g.strokeStyle = 'rgba(6, 48, 24, 0.55)';
      g.strokeText(text, x, y);
      g.fillStyle = '#ffffff';
      g.fillText(text, x, y);
    }
    g.globalAlpha = 1;
  }

  function renderFilm(): void {
    if (film.t < 0) return;
    if (filmPen) {
      filmPen.setTransform(S, 0, 0, S, 0, 0);
      drawFilm(filmPen, film.t, plume, W, H, grainPat, S);
    }
    dom.film.style.opacity = String(Math.min(clamp01(film.t / 0.25), 1 - clamp01((film.t - FILM_CUE - 0.05) / (FILM_END - FILM_CUE - 0.05))));
  }

  // ── the loop: paused while the page is out of sight
  let raf = 0;
  let last: number | null = null;
  let timed = 0;
  let drawn = 0;
  /** Not judged yet: the first pictures wait for the land and for the page to settle. */
  let settling = true;
  /** Times the pictures, and draws them a step softer once they keep coming late. */
  function pace(took: number): void {
    timed += took;
    drawn += 1;
    if (timed < TIMED) return;
    const late = timed / drawn > LATE;
    timed = 0;
    drawn = 0;
    if (!settling && late && softer < SHARPNESS.length - 1) {
      softer += 1;
      fit();
    }
    settling = false;
  }
  const frame = (now: number): void => {
    raf = 0;
    if (dead) return;
    if (last !== null) pace((now - last) / 1000);
    const real = last === null ? 0 : Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;
    // the hit-stop eases the world to a third of its pace and straight back
    hitStop = Math.max(0, hitStop - real);
    const dt = real * (reduce ? 1 : (1 - 0.7 * Math.sin(Math.PI * clamp01(hitStop / 0.12))) * (1 - 0.55 * slowmo));
    update(dt);
    placeButtons();
    render();
    renderOver();
    renderFilm();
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
    H = Math.round(clamp((W * cssH) / cssW, 640, 900));
    BIRD_Y = Math.round(H * 0.72);
    WAIT_Y = Math.round(H * 0.37);
    S = Math.min(SHARPNESS[softer] ?? 1, window.devicePixelRatio || 1);
    for (const c of [dom.canvas, dom.fx, dom.film, low.canvas]) {
      c.width = Math.round(W * S);
      c.height = Math.round(H * S);
    }
    shadow.canvas.width = Math.round((W * S) / 2);
    shadow.canvas.height = Math.round((H * S) / 2);
    birdBuf.canvas.width = Math.round(300 * S);
    birdBuf.canvas.height = Math.round(220 * S);
    for (const r of rows) for (const c of r.clouds) c.place = '';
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
      lastInput = 'pointer';
      sound.wake();
      const el = e.target instanceof Element ? e.target : null;
      if (el?.closest('button, .kv-sheet, .kv-film, .kv-today')) return;
      const p = toStage(e);
      if ((mode === 'play' || mode === 'intro') && Math.hypot(p.x - bird.x, p.y - bird.y) < 36) {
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
      lastInput = 'key';
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (film.t >= 0 && film.t < FILM_SKIP && e.key === 'Escape') {
        skipFilm();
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

  dom.film.addEventListener('pointerdown', skipFilm, { signal });
  dom.skip.addEventListener('click', skipFilm, { signal });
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
  bird.y = H * 0.27;
  const watcher = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => fit());
  if (watcher) watcher.observe(root);
  else window.addEventListener('resize', fit, { signal });
  run();
  let underWay = false;
  const setOff = (): void => {
    if (underWay || dead) return;
    underWay = true;
    dom.loading.classList.add('is-gone');
    later(() => {
      dom.loading.hidden = true;
    }, 900);
    showIntro();
    bird.x = bird.tx = W / 2;
    bird.y = holdY();
  };
  // the land is a picture (scripts/generate-flight-land.mjs), laid on a canvas as sharp as the flight; without it the ground stays plain
  const picture = new Image();
  picture.onload = () => {
    const ground = sheet(W * S, TILE * S);
    if (ground.pen) {
      ground.pen.imageSmoothingQuality = 'high';
      ground.pen.drawImage(picture, 0, 0, ground.canvas.width, ground.canvas.height);
      land = ground.canvas;
    }
    setOff();
  };
  picture.onerror = setOff;
  picture.src = LAND_PICTURE;
  later(setOff, LAND_WAIT_MS);

  return {
    destroy(): void {
      if (dead) return;
      dead = true;
      halt();
      for (const id of timers) window.clearTimeout(id);
      timers.clear();
      life.abort();
      watcher?.disconnect();
      sound.close();
      dom.wrap.remove();
      flock = [];
      rows = [];
      row = null;
    },
  };
}
