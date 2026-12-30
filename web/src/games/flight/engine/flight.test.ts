/**
 * The flight page against a host played by the test: its panels, the calls it makes, what it shows when the host
 * cannot answer, what it saves, and that taking it down leaves nothing running. The canvases have no pen here.
 */
import {
  FLIGHT_TEXT_KEYS,
  type FlightConfig,
  type FlightFinish,
  type FlightHost,
  type FlightOutcome,
  type FlightReply,
  type FlightRoundShown,
  type FlightTexts,
} from '@kurda/shared';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { mountFlight, type FlightMount } from './index';
import * as world from './scene/scene';

const PLACES: Partial<FlightTexts> = {
  meta: 'meta {dialect}',
  askWord: 'askWord {dialect}',
  itMeans: '{word} means {meaning}',
  itIs: 'in {dialect} {meaning} is {word}',
  inARow: '{n} in a row',
  goalMet: 'goalMet {goal}',
  firstTryOf: '{correct} of {total} first',
  starsLabel: '{n} stars',
  notCounted: 'need {needed} got {correct}',
  progress: '{n} of {total}',
};
const texts = { ...Object.fromEntries(FLIGHT_TEXT_KEYS.map((k) => [k, `[${k}]`])), ...PLACES } as FlightTexts;

const ROUND: FlightRoundShown = {
  questions: [
    { prompt: 'ezman', promptKurdish: true, options: ['sky', 'sea'], optionsKurdish: false, golden: false, ask: 'meaning' },
    { prompt: 'bird', promptKurdish: false, options: ['masî', 'teyr', 'dar'], optionsKurdish: true, golden: true, ask: 'word' },
    { prompt: 'ewr', promptKurdish: true, options: ['rain', 'cloud'], optionsKurdish: false, golden: false, ask: 'meaning' },
  ],
};
const ANSWERS = [0, 1, 1];

function makeConfig(over: Partial<FlightConfig> = {}): FlightConfig {
  return {
    texts,
    locale: 'en',
    dir: 'ltr',
    dialectName: 'Kurmancî',
    kurdishDir: 'ltr',
    difficulties: ['beginner', 'intermediate'],
    bird: 1,
    saved: { best: { streak: 0, stars: 0, score: 0 }, goals: { day: 0, done: [] }, muted: true },
    reduceMotion: true,
    insets: { top: 0, bottom: 0 },
    ...over,
  };
}

type Mocked = { [K in keyof FlightHost]: Mock<FlightHost[K]> };

function makeHost(): Mocked {
  const tries = new Map<number, number>();
  return {
    start: vi.fn<FlightHost['start']>(async () => ({ ok: true, data: ROUND })),
    answer: vi.fn<FlightHost['answer']>(async (index: number, choice: number): Promise<FlightReply<FlightOutcome>> => {
      const n = (tries.get(index) ?? 0) + 1;
      tries.set(index, n);
      const answer = ANSWERS[index] ?? 0;
      const correct = choice === answer;
      return { ok: true, data: { correct, firstTry: correct && n === 1, done: correct || n >= 2, answer } };
    }),
    finish: vi.fn<FlightHost['finish']>(async (): Promise<FlightReply<FlightFinish>> => ({ ok: true, data: { counted: true, streak: 4, firstTry: 3, needed: 2 } })),
    save: vi.fn<FlightHost['save']>(),
    haptic: vi.fn<FlightHost['haptic']>(),
    undrawn: vi.fn<FlightHost['undrawn']>(),
    exit: vi.fn<FlightHost['exit']>(),
  };
}

let frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
let now = 0;
let root: HTMLDivElement;
let mounted: FlightMount | null = null;
let landRead = true;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  frames = new Map();
  frameId = 0;
  now = 0;
  landRead = true;
  localStorage.clear();
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    frameId += 1;
    frames.set(frameId, cb);
    return frameId;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => {
    frames.delete(id);
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  // The land's picture, which a test page never reads.
  vi.stubGlobal(
    'Image',
    class {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_: string) {
        setTimeout(() => (landRead ? this.onload : this.onerror)?.(), 50);
      }
    },
  );
  root = document.createElement('div');
  document.body.append(root);
});

afterEach(() => {
  mounted?.destroy();
  mounted = null;
  root.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Leaves the flight. */
function close(): void {
  mounted?.destroy();
  mounted = null;
}

/** Runs the flight for a while: frames and timers together, with the host’s promises settled between them. */
async function fly(seconds: number, step = 50): Promise<void> {
  for (let i = 0; i < Math.round((seconds * 1000) / step); i++) {
    now += step;
    const due = [...frames.values()];
    frames.clear();
    for (const cb of due) cb(now);
    await vi.advanceTimersByTimeAsync(step);
  }
}

/** Lets the valley be drawn by a stand-in, and gives back all it was asked to draw. */
function withValley(): world.SceneState[] {
  const drawn: world.SceneState[] = [];
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((kind: string) => (kind === 'webgl2' ? { getExtension: () => null } : null)) as never);
  vi.spyOn(world, 'makeScene').mockReturnValue({
    resize: () => undefined,
    picture: () => undefined,
    draw: (_dt, state) => drawn.push(state),
    cloudAt: (c) => ({ x: c.x, y: 280, scale: 1 }),
    birdAt: () => ({ x: 195, y: 600 }),
  } as Partial<world.Scene> as world.Scene);
  return drawn;
}

async function open(config = makeConfig(), host = makeHost()): Promise<Mocked> {
  mounted = mountFlight(root, config, host);
  await fly(0.2);
  return host;
}

const $ = <T extends Element = HTMLElement>(sel: string): T => {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error(`missing ${sel}`);
  return el;
};
const clouds = (): HTMLButtonElement[] => [...root.querySelectorAll<HTMLButtonElement>('.kv-choice')];
const chip = (label: string): HTMLButtonElement => {
  const b = [...root.querySelectorAll<HTMLButtonElement>('.kv-chip')].find((c) => c.textContent === label);
  if (!b) throw new Error(`missing chip ${label}`);
  return b;
};

/** Starts a round from the first panel and flies until the first clouds can be chosen. */
async function startRound(): Promise<void> {
  $<HTMLButtonElement>('.kv-go').click();
  await fly(1.2);
}

/** Chooses a cloud by its place in reading order and flies until the next question can be answered. */
async function choose(i: number): Promise<void> {
  const b = clouds()[i];
  if (!b) throw new Error(`no cloud ${i}`);
  expect(b.disabled).toBe(false);
  b.click();
  await fly(2.6);
}

describe('flight page', () => {
  it('opens on the first panel with the host’s words, in the reader’s language and direction', async () => {
    await open(makeConfig({ dir: 'rtl', locale: 'ar' }));
    const wrap = $('.kv');
    expect(wrap.getAttribute('dir')).toBe('rtl');
    expect(wrap.getAttribute('lang')).toBe('ar');
    expect($('.kv-intro').classList.contains('is-on')).toBe(true);
    expect($('.kv-title').textContent).toBe('[title]');
    expect($('.kv-meta').textContent).toBe('meta Kurmancî');
    expect($('.kv-go').textContent).toBe('[start]');
    expect($('.kv-back').getAttribute('aria-label')).toBe('[leaveGame]');
    expect(chip('[beginner]').disabled).toBe(false);
    expect(chip('[beginner]').getAttribute('aria-pressed')).toBe('true');
    expect(chip('[intermediate]').disabled).toBe(false);
    expect(chip('[advanced]').disabled).toBe(true);
    expect($('.kv-bird-name').textContent).toBe('[yourBird]');
  });

  it('starts a round at the difficulty chosen', async () => {
    const host = await open();
    chip('[intermediate]').click();
    expect(chip('[intermediate]').getAttribute('aria-pressed')).toBe('true');
    await startRound();
    expect(host.start).toHaveBeenCalledWith('intermediate');
    expect($('.kv-intro').classList.contains('is-on')).toBe(false);
    expect($('.kv-word').textContent).toBe('ezman');
    expect($('.kv-word').getAttribute('lang')).toBe('ku');
    expect(clouds().map((b) => b.textContent)).toEqual(['sky', 'sea']);
  });

  it('tells the host each try by the question’s place and the cloud’s option', async () => {
    const host = await open();
    await startRound();
    await choose(0);
    expect(host.answer).toHaveBeenLastCalledWith(0, 0);
    expect(host.haptic).toHaveBeenCalledWith('right');
    // the second question asks for the Kurdish word, so its clouds carry Kurdish and the number keys choose
    expect(clouds().map((b) => b.querySelector('span')?.getAttribute('lang'))).toEqual(['ku', 'ku', 'ku']);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '2', code: 'Digit2', bubbles: true }));
    await fly(0.6);
    expect(host.answer).toHaveBeenLastCalledWith(1, 1);
    expect(host.haptic).toHaveBeenCalledWith('golden');
  });

  it('shows the right cloud at once after a miss and brings the word back later', async () => {
    const host = await open();
    await startRound();
    clouds()[1]?.click();
    await fly(0.5);
    expect(host.answer).toHaveBeenLastCalledWith(0, 1);
    expect(clouds()[0]?.dataset.state).toBe('right');
    expect(clouds()[1]?.dataset.state).toBe('wrong');
    const hint = $('.kv-hint');
    expect(hint.classList.contains('is-miss')).toBe(true);
    expect(hint.textContent).toContain('ezman means sky');
    expect(hint.getAttribute('aria-live')).toBe('polite');
    expect(host.haptic).toHaveBeenCalledWith('wrong');
    expect($('.kv-stones').children).toHaveLength(4);
    await fly(2);
    await choose(1);
    await choose(1);
    // the missed word is flown again last, and its try goes to the host under its first place
    expect($('.kv-word').textContent).toBe('ezman');
    const again = clouds().findIndex((b) => b.textContent === 'sky');
    await choose(again);
    expect(host.answer).toHaveBeenLastCalledWith(0, 0);
  });

  it('ends the round with the host’s count and the results panel', async () => {
    const host = await open();
    await startRound();
    await choose(0);
    await choose(1);
    await choose(1);
    await fly(1);
    expect(host.finish).toHaveBeenCalledTimes(1);
    expect($('.kv-result').classList.contains('is-on')).toBe(true);
    expect($('.kv-score').textContent).toBe('[every]');
    expect($('.kv-stars').getAttribute('aria-label')).toBe('3 stars');
    expect($('.kv-counted').textContent).toBe('[counted]');
    expect($('.kv-review').textContent).toContain('[clearSky]');
    expect(root.querySelectorAll('.kv-stars .is-on')).toHaveLength(3);
    expect(host.haptic).toHaveBeenCalledWith('star');
    $<HTMLButtonElement>('.kv-result .kv-ghost').click();
    expect(host.exit).toHaveBeenCalledTimes(1);
  });

  it('saves the new bests and the sound when they change', async () => {
    const host = await open();
    $<HTMLButtonElement>('.kv-sound').click();
    expect(host.save).toHaveBeenLastCalledWith(expect.objectContaining({ muted: false }));
    expect($('.kv-sound').getAttribute('aria-label')).toBe('[soundOn]');
    await startRound();
    await choose(0);
    await choose(1);
    await choose(1);
    await fly(1);
    const last = host.save.mock.calls.at(-1)?.[0];
    expect(last?.best).toEqual({ streak: 3, stars: 3, score: 5 });
    expect(last?.muted).toBe(false);
    expect($('.kv-best').textContent).toContain('[newBest]');
  });

  it('says why a start failed and offers to try again', async () => {
    const host = makeHost();
    host.start.mockResolvedValueOnce({ ok: false, trouble: 'offline' });
    await open(makeConfig(), host);
    await startRound();
    const line = $('.kv-trouble-line');
    expect(line.hidden).toBe(false);
    expect(line.textContent).toBe('[offline]');
    expect($('.kv-go').textContent).toBe('[retry]');
    await startRound();
    expect(host.start).toHaveBeenCalledTimes(2);
    expect($('.kv-word').textContent).toBe('ezman');
  });

  it('shows the host’s trouble on a try and sends the try again on retry', async () => {
    const host = makeHost();
    host.answer.mockResolvedValueOnce({ ok: false, trouble: 'unavailable' });
    await open(makeConfig(), host);
    await startRound();
    clouds()[0]?.click();
    await fly(0.5);
    expect($('.kv-trouble').classList.contains('is-on')).toBe(true);
    expect($('.kv-trouble-text').textContent).toBe('[unavailable]');
    expect($('.kv-trouble .kv-ghost').textContent).toBe('[leaveGame]');
    $<HTMLButtonElement>('.kv-trouble .kv-go').click();
    await fly(0.5);
    expect(host.answer).toHaveBeenCalledTimes(2);
    expect(host.answer).toHaveBeenLastCalledWith(0, 0);
    expect($('.kv-trouble').classList.contains('is-on')).toBe(false);
    expect(clouds()[0]?.dataset.state).toBe('right');
  });

  it('starts a new round when the old one has expired', async () => {
    const host = makeHost();
    host.finish.mockResolvedValueOnce({ ok: false, trouble: 'expired' });
    await open(makeConfig(), host);
    await startRound();
    await choose(0);
    await choose(1);
    await choose(1);
    await fly(1);
    expect($('.kv-trouble-text').textContent).toBe('[expired]');
    expect($('.kv-result').classList.contains('is-on')).toBe(false);
    $<HTMLButtonElement>('.kv-trouble .kv-go').click();
    await fly(1.2);
    expect(host.start).toHaveBeenCalledTimes(2);
    expect(host.start).toHaveBeenLastCalledWith('beginner');
    expect($('.kv-trouble').classList.contains('is-on')).toBe(false);
    expect($('.kv-word').textContent).toBe('ezman');
  });

  it('treats a host that throws as offline, never as a dead end', async () => {
    const host = makeHost();
    host.finish.mockRejectedValueOnce(new Error('gone'));
    await open(makeConfig(), host);
    await startRound();
    await choose(0);
    await choose(1);
    await choose(1);
    await fly(1);
    expect($('.kv-trouble-text').textContent).toBe('[offline]');
    $<HTMLButtonElement>('.kv-trouble .kv-go').click();
    await fly(1.5);
    expect(host.finish).toHaveBeenCalledTimes(2);
    expect($('.kv-result').classList.contains('is-on')).toBe(true);
  });

  it('opens on the pigeon rushing past where the valley can be drawn, lets that be skipped, and flies into the cloud chosen', async () => {
    const drawn = withValley();
    const host = await open(makeConfig({ reduceMotion: false }));
    $<HTMLButtonElement>('.kv-go').click();
    await fly(0.8);
    expect($('.kv').classList.contains('is-opening')).toBe(true);
    expect(drawn.at(-1)?.opening).toBeGreaterThan(0.3);
    expect($('.kv-word').textContent).toBe('');
    expect(host.haptic).toHaveBeenCalledWith('tap');
    $<HTMLButtonElement>('.kv-skip').click();
    await fly(1.5);
    expect($('.kv').classList.contains('is-opening')).toBe(false);
    expect(drawn.at(-1)?.opening).toBeLessThan(0);
    expect($('.kv-word').textContent).toBe('ezman');
    clouds()[0]?.click();
    expect(host.answer).toHaveBeenLastCalledWith(0, 0);
    await fly(4);
    expect(host.haptic).toHaveBeenCalledWith('right');
    expect($('.kv-stones').children[0]?.className).toBe('is-first');
    expect($('.kv-word').textContent).toBe('bird');
  });

  it('is laid together from pictures where the valley cannot be drawn in the round, and flown just the same', async () => {
    const host = await open(makeConfig({ reduceMotion: false }));
    expect($('.kv').classList.contains('kv-plain')).toBe(true);
    expect(document.querySelectorAll('.kv-far img')).toHaveLength(1);
    expect(host.undrawn).toHaveBeenCalledExactlyOnceWith('no drawing in the round');
    $<HTMLButtonElement>('.kv-go').click();
    await fly(1.2);
    expect($('.kv').classList.contains('is-opening')).toBe(true);
    await fly(5);
    expect($('.kv-word').textContent).toBe('ezman');
    clouds()[0]?.click();
    expect(host.answer).toHaveBeenLastCalledWith(0, 0);
    await fly(4);
    expect($('.kv-word').textContent).toBe('bird');
    close();
    // it is not tried again in every flight
    const next = await open();
    expect($('.kv').classList.contains('kv-plain')).toBe(true);
    expect(next.undrawn).not.toHaveBeenCalled();
  });

  it('leaves the clouds in their places while the pigeon flies into one, and the right one in its place after a miss', async () => {
    await open(makeConfig({ reduceMotion: false }));
    $<HTMLButtonElement>('.kv-go').click();
    await fly(6.4);
    const places = (): string[] => clouds().map((b) => /translate\([^)]*\)/.exec(b.style.transform)?.[0] ?? 'nowhere');
    const stood = places();
    expect(new Set(stood).size).toBe(2);
    clouds()[1]?.click();
    // to the wrong one and back, and to the right one as soon as it has been read
    for (let i = 0; i < 28; i++) {
      await fly(0.1);
      expect(places()).toEqual(stood);
    }
    expect(clouds().map((b) => b.dataset.state)).toEqual(['right', 'wrong']);
    await fly(2);
    expect($('.kv-word').textContent).toBe('bird');
  });

  it('leaves through the host from the flight', async () => {
    const host = await open();
    await startRound();
    $<HTMLButtonElement>('.kv-exit').click();
    expect(host.exit).toHaveBeenCalledTimes(1);
    expect($('.kv-exit').getAttribute('aria-label')).toBe('[leaveRound]');
  });

  it('sets off over plain ground when the land cannot be read', async () => {
    landRead = false;
    await open();
    expect($('.kv-loading').classList.contains('is-gone')).toBe(true);
    await startRound();
    expect($('.kv-word').textContent).toBe('ezman');
  });

  it('is drawn more simply on a phone that is late with every picture, remembers it, and as finely as ever on one that keeps up', async () => {
    vi.stubGlobal('devicePixelRatio', 3);
    vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(8);
    withValley();
    await open();
    const fine = $<HTMLCanvasElement>('canvas').width;
    await fly(6, 16);
    expect($<HTMLCanvasElement>('canvas').width).toBe(fine);
    await fly(12, 45);
    const simple = $<HTMLCanvasElement>('canvas').width;
    expect(simple).toBeLessThan(fine / 2);
    // the words over the land stay sharp
    expect($<HTMLCanvasElement>('.kv-fx').width).toBeGreaterThan(simple);
    mounted?.destroy();
    mounted = null;
    await open();
    expect($<HTMLCanvasElement>('canvas').width).toBe(simple);
  });

  it('lays every word where its cloud has just been drawn, and paints it into the cloud unless the drawing is coarse', async () => {
    vi.stubGlobal('devicePixelRatio', 3);
    vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(8);
    const drawn = withValley();
    const asked: number[] = [];
    vi.mocked(world.makeScene).mockReturnValue({
      ...world.makeScene(null as never),
      cloudAt: (c) => {
        asked.push(drawn.length);
        return { x: c.x, y: 280 + drawn.length, scale: 1 };
      },
    });
    await open(makeConfig({ kurdishDir: 'rtl' }));
    await startRound();
    await fly(6, 16);
    expect(asked.at(-1)).toBe(drawn.length);
    expect($('.kv').classList.contains('kv-painted')).toBe(true);
    expect(drawn.at(-1)!.clouds.map((c) => [c.said.lines.join(' '), c.said.rtl])).toEqual([['sky', false], ['sea', false]]);
    // painted or not, the word is there to be read aloud
    expect(clouds().map((b) => b.textContent)).toEqual(['sky', 'sea']);
    await fly(12, 45);
    expect($('.kv').classList.contains('kv-painted')).toBe(false);
  });

  it('opens in a simpler look after a page that the phone ended before its look had proved itself, and only then', async () => {
    vi.stubGlobal('devicePixelRatio', 3);
    vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(8);
    withValley();
    await open();
    const fine = $<HTMLCanvasElement>('canvas').width;
    const left = { ...localStorage };
    await fly(3, 16);
    close();
    await open();
    expect($<HTMLCanvasElement>('canvas').width).toBe(fine);
    close();
    for (const [key, value] of Object.entries(left)) localStorage.setItem(key, value);
    await open();
    expect($<HTMLCanvasElement>('canvas').width).toBeLessThan(fine);
  });

  it('comes back simpler when the phone takes the drawing away in front of the player', async () => {
    vi.stubGlobal('devicePixelRatio', 3);
    vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(8);
    withValley();
    await open();
    const canvas = $<HTMLCanvasElement>('canvas');
    const fine = canvas.width;
    canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
    await fly(0.2, 16);
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(canvas.width).toBeLessThan(fine);
    expect($('.kv').classList.contains('kv-plain')).toBe(false);
  });

  it('keeps a finer look than it needs from flickering: thirty even pictures a second are not late', async () => {
    withValley();
    await open();
    const fine = $<HTMLCanvasElement>('canvas').width;
    await fly(8, 33);
    expect($<HTMLCanvasElement>('canvas').width).toBe(fine);
  });

  it('is as finely drawn after a flight as before it, though a panel takes half the pictures a flight does', async () => {
    withValley();
    for (let flight = 0; flight < 8; flight++) {
      await open();
      await fly(2.3 + flight * 0.13, 17);
      $<HTMLButtonElement>('.kv-go').click();
      await fly(3.1 + flight * 0.17, 17);
      close();
    }
    expect(localStorage.getItem('kevok.look')).toBeNull();
  });

  it('is drawn half as often once nobody has touched it for a while, and as often as ever at the next touch', async () => {
    const drawn = withValley();
    await open();
    $<HTMLButtonElement>('.kv-go').click();
    await fly(1.2, 17);
    const each = async (seconds: number): Promise<number> => {
      const before = drawn.length;
      await fly(seconds, 17);
      return (drawn.length - before) / seconds;
    };
    expect(await each(6)).toBeGreaterThan(50);
    await fly(8, 17);
    expect(await each(4)).toBeLessThan(32);
    $('.kv-word').dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(await each(4)).toBeGreaterThan(50);
    expect(localStorage.getItem('kevok.look')).toBeNull();
  });

  it('shows with a hand how it is played, in the first question ever asked here and until a cloud is chosen', async () => {
    withValley();
    await open(makeConfig({ reduceMotion: false }));
    $<HTMLButtonElement>('.kv-go').click();
    await fly(6);
    const hand = $('.kv-hand');
    expect(hand.classList.contains('is-on')).toBe(true);
    const at = (): number => Number(/translate\(([\d.]+)px/.exec(hand.style.transform)![1]);
    const seen = new Set<number>();
    for (let i = 0; i < 30; i++) {
      await fly(0.1);
      seen.add(Math.round(at()));
    }
    // it stood at every cloud, not at the right one alone
    for (const x of [97.5, 292.5]) expect([...seen].some((s) => Math.abs(s - x) <= 1)).toBe(true);
    clouds()[0]!.click();
    await fly(4);
    expect(hand.classList.contains('is-on')).toBe(false);
    close();
    await open(makeConfig({ reduceMotion: false, saved: { best: { streak: 2, stars: 1, score: 4 }, goals: { day: 0, done: [] }, muted: true } }));
    $<HTMLButtonElement>('.kv-go').click();
    await fly(6);
    expect($('.kv-hand').classList.contains('is-on')).toBe(false);
  });

  it('is laid together from pictures on a phone that cannot keep up with the simplest drawing, on a canvas of its own', async () => {
    withValley();
    const host = await open();
    const round = $('canvas');
    await fly(16, 130);
    expect($('.kv').classList.contains('kv-plain')).toBe(true);
    expect(host.undrawn).toHaveBeenCalledExactlyOnceWith('too slow: 130 ms a picture');
    expect($('canvas')).not.toBe(round);
    expect(round.isConnected).toBe(false);
    await startRound();
    clouds()[0]?.click();
    expect(host.answer).toHaveBeenLastCalledWith(0, 0);
  });

  it('takes everything down on destroy and stops every timer and frame', async () => {
    const host = await open();
    await startRound();
    expect(root.children).toHaveLength(1);
    mounted?.destroy();
    mounted = null;
    expect(root.children).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
    expect(frames.size).toBe(0);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '1', code: 'Digit1', bubbles: true }));
    await fly(1);
    expect(host.answer).not.toHaveBeenCalled();
    expect(frames.size).toBe(0);
  });
});
