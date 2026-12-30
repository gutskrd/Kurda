/**
 * The flight's page around its canvases: the controls over the flight, the panels that open and end it, and the
 * hidden words a screen reader needs. Every word on it comes from the texts the host gives.
 */
import type { FlightConfig, FlightTexts, GameDifficulty } from '@kurda/shared';

/** Fills `{name}` places in a text; a place with no value is left as it is. */
export function fill(text: string, vars: Readonly<Record<string, string | number>> = {}): string {
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole));
}

const SVG = 'http://www.w3.org/2000/svg';

/** A small drawn icon, hidden from screen readers since the control around it carries the words. */
export function icon(d: string, extra?: (svg: SVGSVGElement) => void): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 256 256');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  if (d) {
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  extra?.(svg);
  return svg;
}

export const ICONS = {
  close:
    'M208.49,191.51a12,12,0,0,1-17,17L128,145,64.49,208.49a12,12,0,0,1-17-17L111,128,47.51,64.49a12,12,0,0,1,17-17L128,111l63.51-63.52a12,12,0,0,1,17,17L145,128Z',
  back: 'M228,128a12,12,0,0,1-12,12H69l51.52,51.51a12,12,0,0,1-17,17l-72-72a12,12,0,0,1,0-17l72-72a12,12,0,0,1,17,17L69,116H216A12,12,0,0,1,228,128Z',
  check: 'M232.49,80.49l-128,128a12,12,0,0,1-17,0l-56-56a12,12,0,1,1,17-17L96,183,215.51,63.51a12,12,0,0,1,17,17Z',
  bolt: 'M213.85,125.46l-112,120a8,8,0,0,1-13.69-7l14.66-73.33L45.19,143.49a8,8,0,0,1-3-13l112-120a8,8,0,0,1,13.69,7L153.18,90.9l57.63,21.61a8,8,0,0,1,3,12.95Z',
  star:
    'M234.29,114.85l-45,38.83L203,211.75a16.4,16.4,0,0,1-24.5,17.82L128,198.49,77.47,229.57A16.4,16.4,0,0,1,53,211.75l13.76-58.07-45-38.83A16.46,16.46,0,0,1,' +
    '31.08,86l59-4.76,22.76-55.08a16.36,16.36,0,0,1,30.27,0l22.75,55.08,59,4.76a16.46,16.46,0,0,1,9.37,28.86Z',
  soundOn:
    'M160,32.25V223.69a8.29,8.29,0,0,1-3.91,7.18,8,8,0,0,1-9-.56l-65.57-51A4,4,0,0,1,80,176.16V79.84a4,4,0,0,1,1.55-3.15l65.57-51a8,8,0,0,1,10,.16A8.27,8.27,0,0,' +
    '1,160,32.25ZM60,80H32A16,16,0,0,0,16,96v64a16,16,0,0,0,16,16H60a4,4,0,0,0,4-4V84A4,4,0,0,0,60,80Zm126.77,20.84a8,8,0,0,0-.72,11.3,24,24,0,0,1,0,31.72,8,8,0,1,' +
    '0,12,10.58,40,40,0,0,0,0-52.88A8,8,0,0,0,186.74,100.84Zm40.89-26.17a8,8,0,1,0-11.92,10.66,64,64,0,0,1,0,85.34,8,8,0,1,0,11.92,10.66,80,80,0,0,0,0-106.66Z',
  soundOff:
    'M213.92,210.62a8,8,0,1,1-11.84,10.76L160,175.09v48.6a8.29,8.29,0,0,1-3.91,7.18,8,8,0,0,1-9-.56l-65.55-51A4,4,0,0,1,80,176.18V87.09L42.08,45.38A8,8,0,1,1,' +
    '53.92,34.62Zm-27.21-55.46a8,8,0,0,0,11.29-.7,40,40,0,0,0,0-52.88,8,8,0,1,0-12,10.57,24,24,0,0,1,0,31.72A8,8,0,0,0,186.71,155.16Zm40.92-80.49a8,8,0,1,0-11.92,' +
    '10.66,64,64,0,0,1,0,85.34,8,8,0,1,0,11.92,10.66,80,80,0,0,0,0-106.66ZM153,119.87a4,4,0,0,0,7-2.7V32.25a8.27,8.27,0,0,0-2.88-6.4,8,8,0,0,0-10-.16L103.83,' +
    '59.33a4,4,0,0,0-.5,5.85ZM60,80H32A16,16,0,0,0,16,96v64a16,16,0,0,0,16,16H60a4,4,0,0,0,4-4V84A4,4,0,0,0,60,80Z',
  hand:
    'M224,104v50.93c0,46.2-36.85,84.55-83,85.06A83.71,83.71,0,0,1,80.6,215.4C58.79,192.33,34.15,136,34.15,136a16,16,0' +
    ',0,1,6.53-22.23c7.66-4,17.1-.84,21.4,6.62l21,36.44a6.09,6.09,0,0,0,6,3.09l.12,0A8.19,8.19,0,0,0,96,151.74V32a16,' +
    '16,0,0,1,16.77-16c8.61.4,15.23,7.82,15.23,16.43V104a8,8,0,0,0,8.53,8,8.17,8.17,0,0,0,7.47-8.25V88a16,16,0,0,1,16' +
    '.77-16c8.61.4,15.23,7.82,15.23,16.43V112a8,8,0,0,0,8.53,8,8.17,8.17,0,0,0,7.47-8.25v-7.28c0-8.61,6.62-16,15.23-1' +
    '6.43A16,16,0,0,1,224,104Z',
} as const;

/** A low sun: a disc and its eight rays, for the golden cloud's line. */
export function sunIcon(): SVGSVGElement {
  return icon('', (svg) => {
    const disc = document.createElementNS(SVG, 'circle');
    disc.setAttribute('cx', '128');
    disc.setAttribute('cy', '128');
    disc.setAttribute('r', '44');
    const rays = document.createElementNS(SVG, 'path');
    rays.setAttribute('d', 'M128 20v28M128 208v28M20 128h28M208 128h28M51.6 51.6l19.8 19.8M184.6 184.6l19.8 19.8M51.6 204.4l19.8-19.8M184.6 71.4l19.8-19.8');
    rays.setAttribute('fill', 'none');
    rays.setAttribute('stroke', 'currentColor');
    rays.setAttribute('stroke-width', '20');
    rays.setAttribute('stroke-linecap', 'round');
    svg.append(disc, rays);
  });
}

interface Props {
  class?: string;
  text?: string;
  attrs?: Record<string, string>;
}

/** An element with its class, words and attributes. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Array<Node | null>): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props.class) el.className = props.class;
  if (props.text !== undefined) el.textContent = props.text;
  for (const [k, v] of Object.entries(props.attrs ?? {})) el.setAttribute(k, v);
  for (const c of children) if (c) el.append(c);
  return el;
}

/** A real button with the words it shows, or, for one that shows only an icon, the words it is announced by. */
export function button(cls: string, label: string, glyph?: SVGSVGElement): HTMLButtonElement {
  const b = h('button', { class: cls, attrs: { type: 'button' } });
  if (glyph) {
    b.setAttribute('aria-label', label);
    b.append(glyph);
  } else b.textContent = label;
  return b;
}

export const DIFFICULTIES: readonly GameDifficulty[] = ['beginner', 'intermediate', 'advanced'];

export interface FlightDom {
  wrap: HTMLDivElement;
  stage: HTMLDivElement;
  canvas: HTMLCanvasElement;
  fx: HTMLCanvasElement;
  choices: HTMLDivElement;
  hud: HTMLDivElement;
  exit: HTMLButtonElement;
  stones: HTMLOListElement;
  ask: HTMLDivElement;
  word: HTMLDivElement;
  hint: HTMLParagraphElement;
  combo: HTMLDivElement;
  comboText: HTMLSpanElement;
  hand: HTMLDivElement;
  help: HTMLDivElement;
  sound: HTMLButtonElement;
  soundPath: SVGPathElement;
  today: HTMLDivElement;
  goals: HTMLUListElement;
  birdName: HTMLSpanElement;
  toast: HTMLDivElement;
  toastText: HTMLSpanElement;
  intro: HTMLElement;
  back: HTMLButtonElement;
  levels: Map<GameDifficulty, HTMLButtonElement>;
  introTrouble: HTMLParagraphElement;
  go: HTMLButtonElement;
  result: HTMLElement;
  stars: HTMLDivElement;
  score: HTMLParagraphElement;
  best: HTMLParagraphElement;
  counted: HTMLParagraphElement;
  points: HTMLElement;
  streak: HTMLElement;
  flock: HTMLElement;
  resultGoals: HTMLUListElement;
  review: HTMLDivElement;
  again: HTMLButtonElement;
  done: HTMLButtonElement;
  trouble: HTMLElement;
  troubleText: HTMLParagraphElement;
  retry: HTMLButtonElement;
  leave: HTMLButtonElement;
  skip: HTMLButtonElement;
  loading: HTMLDivElement;
}

/** A panel that rises from below, its top edge a row of round cloud tops. */
function panel(cls: string, labelledBy: string, ...children: Node[]): HTMLElement {
  const s = h('section', { class: `kv-sheet ${cls}`, attrs: { 'aria-labelledby': labelledBy, 'aria-hidden': 'true', inert: '' } });
  s.append(h('div', { class: 'kv-tops', attrs: { 'aria-hidden': 'true' } }), h('div', { class: 'kv-sheet-body' }, ...children));
  return s;
}

/** Builds the whole page for a flight, set to the reader's language and direction, in `root`. */
export function buildDom(root: HTMLElement, config: FlightConfig, uid: string): FlightDom {
  const t: FlightTexts = config.texts;
  const id = (name: string): string => `${uid}-${name}`;
  const wrap = h('div', { class: 'kv', attrs: { dir: config.dir, lang: config.locale } });
  wrap.style.setProperty('--kv-top', `${Math.max(0, config.insets.top)}px`);
  wrap.style.setProperty('--kv-bottom', `${Math.max(0, config.insets.bottom)}px`);
  if (config.reduceMotion) wrap.classList.add('kv-still');
  const stage = h('div', { class: 'kv-stage' });

  const canvas = h('canvas', { class: 'kv-canvas', attrs: { 'aria-hidden': 'true' } });
  const choices = h('div', { class: 'kv-choices', attrs: { role: 'group', 'aria-labelledby': id('word') } });

  const exit = button('kv-icon kv-glass kv-exit', t.leaveRound, icon(ICONS.close));
  const stones = h('ol', { class: 'kv-stones kv-glass' });
  const word = h('div', { class: 'kv-word', attrs: { id: id('word') } });
  const hint = h('p', { class: 'kv-hint', attrs: { role: 'status', 'aria-live': 'polite' } });
  const ask = h('div', { class: 'kv-ask kv-glass' }, word, hint);
  const comboText = h('span');
  const combo = h('div', { class: 'kv-combo kv-glass', attrs: { 'aria-hidden': 'true' } }, icon(ICONS.bolt), comboText);
  const hud = h('div', { class: 'kv-hud is-away', attrs: { inert: '' } }, h('div', { class: 'kv-top' }, exit, stones), ask, combo);

  const fx = h('canvas', { class: 'kv-fx', attrs: { 'aria-hidden': 'true' } });
  const help = h('div', { class: 'kv-help kv-glass', text: t.help });
  // shows how it is played, for a first flight: the words under it say the same
  const hand = h('div', { class: 'kv-hand', attrs: { 'aria-hidden': 'true' } }, icon(ICONS.hand));
  const soundGlyph = icon(ICONS.soundOn);
  const sound = button('kv-icon kv-glass kv-sound', config.saved.muted ? t.soundOff : t.soundOn, soundGlyph);
  const soundPath = soundGlyph.querySelector('path')!;

  const goals = h('ul', { class: 'kv-goals' });
  const today = h('div', { class: 'kv-today kv-glass' }, h('p', { class: 'kv-label', text: t.todayGoals, attrs: { id: id('today') } }), goals);
  goals.setAttribute('aria-labelledby', id('today'));
  const birdName = h('span', { class: 'kv-bird-name kv-glass', text: t.yourBird });
  const toastText = h('span');
  const toast = h('div', { class: 'kv-toast kv-glass', attrs: { role: 'status', 'aria-live': 'polite' } }, icon(ICONS.check), toastText);

  // the way out while no flight is on, in the corner where the flight has its own
  const back = button('kv-icon kv-glass kv-back', t.leaveGame, icon(ICONS.back));

  // the first panel: the game's name, the difficulty and the one green button
  const levels = new Map<GameDifficulty, HTMLButtonElement>();
  const chips = h('div', { class: 'kv-chips' });
  for (const d of DIFFICULTIES) {
    const chip = button('kv-chip', t[d]);
    const offered = config.difficulties.includes(d);
    chip.setAttribute('aria-pressed', 'false');
    chip.disabled = !offered;
    levels.set(d, chip);
    chips.append(chip);
  }
  const introTrouble = h('p', { class: 'kv-trouble-line', attrs: { role: 'alert' } });
  introTrouble.hidden = true;
  const go = button('kv-go', t.start);
  const meaning = t.meaning && t.meaning !== t.title ? h('p', { class: 'kv-meaning', text: t.meaning }) : null;
  const intro = panel(
    'kv-intro',
    id('title'),
    h(
      'div',
      { class: 'kv-head' },
      h('p', { class: 'kv-meta', text: fill(t.meta, { dialect: config.dialectName }) }),
      h('h1', { class: 'kv-title', text: t.title, attrs: { id: id('title') } }),
      meaning,
      h('p', { class: 'kv-line', text: fill(t.line, { dialect: config.dialectName }) }),
    ),
    h('fieldset', { class: 'kv-levels' }, h('legend', { text: t.difficulty }), chips),
    introTrouble,
    go,
  );

  // the last panel: stars, the score, what the round counted for, today's goals and the words to practise
  const stars = h('div', { class: 'kv-stars', attrs: { role: 'img' } }, icon(ICONS.star), icon(ICONS.star), icon(ICONS.star));
  const score = h('p', { class: 'kv-score' });
  const best = h('p', { class: 'kv-best' });
  const counted = h('p', { class: 'kv-counted' });
  const tile = (label: string): [HTMLLIElement, HTMLElement] => {
    const b = h('b', { text: '0' });
    return [h('li', {}, b, h('span', { text: label })), b];
  };
  const [pointsTile, points] = tile(t.points);
  const [streakTile, streak] = tile(t.bestStreak);
  const [flockTile, flock] = tile(t.flock);
  const resultGoals = h('ul', { class: 'kv-goals' });
  resultGoals.setAttribute('aria-labelledby', id('today'));
  const review = h('div', { class: 'kv-review' });
  const again = button('kv-go', t.again);
  const done = button('kv-ghost', t.done);
  const result = panel(
    'kv-result',
    id('complete'),
    h('div', { class: 'kv-head' }, h('p', { class: 'kv-meta', text: t.complete, attrs: { id: id('complete') } }), stars, score, best, counted),
    h('ul', { class: 'kv-tiles' }, pointsTile, streakTile, flockTile),
    resultGoals,
    review,
    h('div', { class: 'kv-actions' }, again, done),
  );

  // when the server cannot be reached or the round is gone: what happened, and a way on or a way out
  const troubleText = h('p', { class: 'kv-trouble-text', attrs: { id: id('trouble'), role: 'alert' } });
  const retry = button('kv-go', t.retry);
  const leave = button('kv-ghost', t.leaveGame);
  const trouble = panel('kv-trouble', id('trouble'), troubleText, h('div', { class: 'kv-actions' }, retry, leave));

  const skip = button('kv-skip kv-glass', t.skip);
  const loading = h('div', { class: 'kv-loading', attrs: { role: 'status' } }, h('span', { class: 'kv-sr', text: t.loading }));

  stage.append(
    canvas,
    choices,
    hud,
    fx,
    hand,
    help,
    sound,
    back,
    today,
    birdName,
    toast,
    intro,
    result,
    trouble,
    skip,
    loading,
  );
  wrap.append(stage);
  root.append(wrap);
  return {
    wrap,
    stage,
    canvas,
    fx,
    choices,
    hud,
    exit,
    stones,
    ask,
    word,
    hint,
    combo,
    comboText,
    hand,
    help,
    sound,
    soundPath,
    today,
    goals,
    birdName,
    toast,
    toastText,
    intro,
    back,
    levels,
    introTrouble,
    go,
    result,
    stars,
    score,
    best,
    counted,
    points,
    streak,
    flock,
    resultGoals,
    review,
    again,
    done,
    trouble,
    troubleText,
    retry,
    leave,
    skip,
    loading,
  };
}

/** Opens or closes a panel: closed, it is out of the reading order and cannot take focus. */
export function showPanel(el: HTMLElement, on: boolean): void {
  el.classList.toggle('is-on', on);
  el.toggleAttribute('inert', !on);
  if (on) el.removeAttribute('aria-hidden');
  else el.setAttribute('aria-hidden', 'true');
}
