/**
 * Game covers as the apps request them (drawn in game-covers.ts): one per game on the Games page, still or in moving
 * parts. A cover fills its square edge to edge; the apps round the corners. Each game also has a page tint
 * (`gameEmblemTone`) and a stamp hue (`gameEmblemHue`). The moving version is split into parts (`gameEmblemLayers`)
 * that the apps animate with transforms and opacity only, so nothing is redrawn; under reduced motion they show the
 * still cover.
 */
import { GAME_EMBLEM_SAMPLES, sample, type Cover, type GamePose } from './game-acting.js';
import { COVERS, COVER_BLEED, COVER_GROUNDS } from './game-covers.js';
import { Drawing, checkSize, mix, prefixFor } from './svg.js';
import type { HueName } from '../hues.js';
import { HUE_OF, hasCover, type CoverName, type GameEmblem } from './game-hues.js';
import { paintedParts, type PaintedBox } from './game-painted.js';

export { GAME_EMBLEM_SAMPLES, type GamePose };
export { EXERCISE_COVERS, GAME_EMBLEMS, PLAY_GAME_EMBLEM, hasCover, isGameEmblem, playGameHue, type CoverName, type GameEmblem } from './game-hues.js';

export interface GameArtOptions {
  /** Size in pixels; the drawing is square. */
  size?: number;
  /** More of the picture on every side of the square, on ground of the same colour, for a page it opens out into. */
  open?: boolean;
  /** The accessible label; the apps print the game's name beside it and hide the picture from screen readers. */
  title?: string;
  idPrefix?: string;
}

/** Each game's page tint, taken from its cover, bright enough for light and dark themes. No two games share one. */
const TONES: Readonly<Record<GameEmblem, string>> = {
  peyvok: '#3fa45b',
  rhyme: '#e96a9c',
  race: '#f08a34',
  'memory-thief': '#5b8fb8',
  detective: '#74bdea',
  'last-letter': '#7f9a45',
  impostor: '#b07a4c',
  'who-am-i': '#2fa7a0',
  quiz: '#e0604f',
  'cloud-flight': '#4f96d8',
  colouring: '#2f9593',
};

function coverOf(game: CoverName): Cover {
  if (!hasCover(game)) throw new RangeError(`art: no game called ${String(game)}`);
  return COVERS[game];
}

/** The colour a game's own page is tinted with. */
export function gameEmblemTone(game: GameEmblem): string {
  coverOf(game);
  return TONES[game];
}

/** The colour a game's cover stands on, which a page showing it large goes on in. */
export function gameEmblemGround(game: CoverName): string {
  coverOf(game);
  return COVER_GROUNDS[game];
}

/** What a page in a game's colour is drawn with. */
export interface GameGroundTones {
  /** The colour itself, up behind the phone's clock. */
  base: string;
  /** The paler disc behind the subject, as on the cover. */
  disc: string;
  /** Writing, and its quieter kind. */
  ink: string;
  inkSoft: string;
  /** A clock running out, or something refused. */
  alarm: string;
  /** The page is dark and its writing pale. */
  dark: boolean;
}

/** The memory thief comes by night: by day the page is moonlight, since the night itself softens to a grey. */
const MOONLIGHT = '#7fb0c9';

/** What a game's colour is softened with by day: warm paper. */
const DAYLIGHT = '#f7f4ed';

/** How light a page is by night, and how far its strongest colour stands from its weakest, of 1. */
const NIGHT_LIGHT = 0.165;
const NIGHT_COLOUR = 0.104;

/** The same hue late in the evening: a deep shade that keeps its colour, where mixing with grey would turn it to mud. */
function nightOf(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const middle = (max + min) / 2;
  const spread = max === min ? 0 : NIGHT_COLOUR / (max - min);
  return `#${[r, g, b].map((part) => Math.round((NIGHT_LIGHT + (part - middle) * spread) * 255).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * The colours of a game's page while it is played: its cover's colour, much softened, so that the pieces on it are the
 * strongest thing to look at and a long round stays easy on the eyes. By night it is the same colour as a dark shade. A
 * round without a cover gives its colour itself.
 */
export function gameGroundTones(of: CoverName | `#${string}`, scheme: 'light' | 'dark'): GameGroundTones {
  const dark = scheme === 'dark';
  const cover = of.startsWith('#') ? of : of === 'memory-thief' && !dark ? MOONLIGHT : gameEmblemGround(of as CoverName);
  const base = dark ? nightOf(cover) : mix(cover, DAYLIGHT, 0.72);
  const ink = dark ? '#f3f8fa' : '#1b2831';
  return { base, disc: mix(base, dark ? cover : '#ffffff', dark ? 0.06 : 0.4), ink, inkSoft: mix(ink, base, dark ? 0.24 : 0.22), alarm: dark ? '#ffb3a8' : '#a3182a', dark };
}

/** An open cover's width over its square's. */
export const GAME_EMBLEM_OPEN = 1 + (2 * COVER_BLEED) / 120;

/** The hue a game's stamp is printed in. */
export function gameEmblemHue(game: GameEmblem): HueName {
  coverOf(game);
  return HUE_OF[game];
}


/** A game's cover, still: every part where it is drawn. */
export function gameEmblemSvg(opts: GameArtOptions & { game: CoverName }): string {
  const cover = coverOf(opts.game);
  const size = checkSize(opts.size, 120);
  const dr = new Drawing(prefixFor(opts.idPrefix, 'game-emblem', opts.game));
  for (const part of cover.parts) part.draw(dr);
  return opts.open ? dr.svg(size * GAME_EMBLEM_OPEN, opts.title ?? cover.title, COVER_BLEED) : dr.svg(size, opts.title ?? cover.title);
}

/** One part of a moving cover: its picture, its pivot, and its pose at every sample of the loop. */
export interface GameEmblemLayer {
  svg: string;
  /** In picture units, 0 to 120 from the upper left. */
  pivot: readonly [number, number];
  /** The box, in picture units, that holds all it paints. */
  painted: PaintedBox;
  /** GAME_EMBLEM_SAMPLES + 1 poses, evenly spaced over the loop; null for a part that never moves. */
  poses: GamePose[] | null;
}

/** How long a game's cover takes to play once. */
export function gameEmblemLoopMs(game: CoverName): number {
  return coverOf(game).loopMs;
}

/** A game's cover in moving parts, back to front; each part is a full-size picture, so the apps stack and move them. */
export function gameEmblemLayers(opts: GameArtOptions & { game: CoverName }): GameEmblemLayer[] {
  const cover = coverOf(opts.game);
  const size = checkSize(opts.size, 120);
  const prefix = prefixFor(opts.idPrefix, 'game-emblem-layers', opts.game);
  const painted = paintedParts(opts.game);
  return cover.parts.map((part, i) => {
    const dr = new Drawing(`${prefix}l${i}`);
    part.draw(dr);
    const svg = opts.open ? dr.svg(size * GAME_EMBLEM_OPEN, opts.title ?? cover.title, COVER_BLEED) : dr.svg(size, opts.title ?? cover.title);
    return { svg, pivot: part.pivot ?? [60, 60], painted: painted[i]!, poses: part.keys ? sample(part.keys) : null };
  });
}
