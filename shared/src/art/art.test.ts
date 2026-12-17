import { describe, expect, it } from 'vitest';
import {
  BADGE_FAMILIES,
  BADGE_KEYS,
  BADGES,
  badgeArt,
  isBadgeKey,
  RANK_BADGE,
  LEAGUE_TIERS,
  RANK_TIERS,
  SEASON_FRAME_INNER,
  SEASON_FRAME_SHINE,
  SEASONS,
  SMALL_BADGE,
  badgeColour,
  badgeShineSvg,
  badgeShines,
  badgeSvg,
  leagueEmblemSvg,
  placementEmblemSvg,
  rankEmblemSvg,
  seasonFrameShineSvg,
  seasonFrameSvg,
  type BadgeKey,
  type BadgeTier,
} from './index.js';
import { coinSvg } from './currency.js';
import { plusSealSvg } from './plus-seal.js';
import { wordSetSvg } from './word-sets.js';
import {
  CARD_RIM,
  FACE_CLEAR,
  IMPOSTOR_CATEGORY_PICTURES,
  IMPOSTOR_EMBLEMS_DRAWN,
  IMPOSTOR_WAYS_DRAWN,
  impostorCategoriesInOrder,
  impostorCategoryRank,
  impostorCategorySvg,
  impostorCategoryTone,
  impostorEmblemSvg,
  impostorWaySvg,
  impostorWayTone,
} from './impostor.js';
import {
  GAME_EMBLEMS,
  GAME_EMBLEM_SAMPLES,
  PLAY_GAME_EMBLEM,
  gameEmblemNamed,
  gameEmblemHue,
  gameEmblemLayers,
  gameEmblemLoopMs,
  gameEmblemSvg,
  gameEmblemTone,
  isGameEmblem,
  playGameHue,
} from './games.js';
import { isHueName } from '../hues.js';
import { PLAY_GAMES } from '../play.js';
import { GAME_NAMES } from '../games/names.js';
import { LETTERS, letter } from './ink.js';
import { DICTIONARY_TILE, dictionaryStillSvg, dictionarySvg, dictionaryTileSvg, dictionaryTiles } from './dictionary.js';
import { EMAIL_PICTURES, emailPictureLoopMs, emailPictureStill, emailPictureSvg, emailPictureTone, type EmailPicture } from './email.js';
import { PODIUM_ART_BLOCKS, PODIUM_ART_NUMERAL, PODIUM_ART_STAR, TICKET_ART_BOX, TICKET_ART_TEAR, TICKET_ART_TILES, podiumBlockPath } from './ticket.js';
import { UNIT_TONES } from '../lesson-path.js';
import {
  PATH_CHEST_PARTS,
  PATH_GOLD,
  PATH_MILESTONE_ART,
  PATH_REST,
  PATH_STAMP_TOOL,
  PATH_STOP_ART,
  PATH_STOP_LOOKS,
  PATH_STOP_TONES,
  pathChestSvg,
  pathCoinSvg,
  pathKilimSvg,
  pathMilestoneSvg,
  pathSignpostSvg,
  PATH_SEAL,
  PATH_WAX,
  pathWaxSvg,
  pathWaxColours,
  pathSealFireSvg,
  PATH_SEAL_FLAME,
  pathStopSvg,
  tilePath,
  type PathStopLook,
} from './path-land.js';
import { fireColours } from './fire-colours.js';
import { CHAPTER_ART, CHAPTER_ART_IDS, CHAPTER_ART_LOOP, CHAPTER_LOOP_KINDS, chapterArtOf, chapterArtSvg } from './chapter-art.js';
import { PATH_SCENES, PATH_SCENE_BOX, PATH_SCENE_IDS, PATH_SCENE_SPRITES, PATH_SCENE_SPRITE_BOX, PATH_SLATE_LETTERS, pathScenePropSvg, pathSceneSpriteSvg, pathSceneStill } from './path-scenes.js';
import { PATH_LANDMARK_LOOP, pathLandmarkSvg, pathLoopSvg } from './path-landmark.js';
import { PATH_LANDMARKS } from '../path-world.js';
import { WORD_SET_IDS } from '../word-sets/words.js';
import {
  CHEST_BOX,
  CHEST_FOOT,
  CHEST_HOP,
  CHEST_HOP_BLOOM,
  CHEST_HOP_BLOOM_SIZE,
  CHEST_HOP_LAND,
  CHEST_HOP_LID,
  CHEST_HOP_LIGHT,
  CHEST_HOP_MS,
  CHEST_HOP_RAYS,
  CHEST_HOP_RAYS_REACH,
  CHEST_HOP_SEAM,
  CHEST_HOP_SHADOW,
  CHEST_HOP_SPARKLE,
  CHEST_KNOCK,
  CHEST_KNOCK_LIFT,
  CHEST_KNOCK_MS,
  CHEST_LAYERS,
  CHEST_LID_AJAR,
  CHEST_LID_AWAY,
  CHEST_LID_RISE,
  CHEST_MOTES,
  CHEST_MOTE_MS,
  CHEST_OPEN_TOP,
  CHEST_TINTS,
  CHEST_TWINKLES,
  CHEST_TWINKLE_MS,
  chestDrawing,
  chestGlint,
  chestHopAt,
  chestKnockPose,
  chestLayerSvg,
  chestLidAway,
  chestLidPose,
  chestLidRise,
  chestMote,
  chestSvg,
  chestTwinkle,
  type ChestHopCurve,
  type ChestLayerId,
  type ChestPose,
} from './chest.js';
import type { ChestTier } from '../quests.js';
import { SEASON_ICONS } from './icons.js';
import { BADGE_GLYPHS, GLYPH_VIEWBOX } from './badge-glyphs.js';
import { SHAPES } from './shapes.js';
import { SMALL_EMBLEM, TINY_EMBLEM } from './ranks.js';
import { TINY_BADGE, hasBadgeGlyph } from './badges.js';
import { dayMedalSvg, streakMedalSvg } from './medals.js';
import { TREE_FOOT, TREE_TOP, TREE_WATER_LANDS, hasTreeArt, treeColour, treeSeasonAir, treeSvg, waterDropSvg, wateringCanSvg } from './trees.js';
import { SKIES, TREE_SKIES, treeAir, treeCloudSvg, treeSceneSvg, treeSkyAt, treeStudioSvg } from './tree-scene.js';
import { TREE_SEASONS, treeSeasonAt } from '../tree.js';
import { TODAY_SCENE_LIFE, todaySceneSvg } from './today.js';
import {
  LETTER_BIRD_FEET,
  LETTER_FLIGHT,
  LETTER_OPENING,
  LETTER_PLAY,
  LETTER_SILL,
  LETTER_WINDOW_DEPTH,
  LETTER_WINDOW_PARTS,
  letterBirdSvg,
  letterEnvelopeSvg,
  letterFlightShadow,
  letterPlayShadow,
  letterPlayShows,
  letterShadowSvg,
  letterWindowSvg,
} from './letters.js';
import { PIGEON_PECK, PIGEON_POSES, PIGEON_REACH, pigeonBeakTip, pigeonHolds } from './pigeon.js';
import {
  LETTER_FAR_OFF,
  LETTER_NOTES,
  LETTER_PLAY_BESIDE,
  LETTER_SILL_SPOTS,
  LETTER_SKY,
  LETTER_SPRITES,
  letterDrifts,
  letterFlightFrom,
  letterSillBox,
  letterSillShift,
  letterSpriteSvg,
  type LetterSpot,
} from './letter-sky.js';
import { LETTER_BIRDS } from '../letters.js';
import { letterPaperSvg } from './letter-paper.js';
import { WORD_PICTURES, WORD_PICTURE_IDS, wordPictureSvg, type WordPictureId } from './word-pictures.js';
import { detectiveStrangerSvg, detectiveSuspectSvg } from './suspects.js';
import { DETECTIVE_SUSPECT_ICONS, type DetectiveSuspectIcon } from '../games/detective/rules.js';
import { VALLEY, warm } from './valley.js';
import { WORD_PICTURES as SHARED_WORD_PICTURES, wordPictureSvg as sharedWordPictureSvg } from '../index.js';
import { DRAW_TOOLS, PAINTS, PAPER_H, PAPER_STYLES, PAPER_TONES, PAPER_W, STICKERS, paperColors, type PaperSticker, type PaperStroke } from '../letter-paper.js';
import { TREE_HEALTHS, TREE_SPECIES, TREE_STAGES, type TreeStage } from '../tree.js';
import { escapeXml } from './svg.js';
import { BADGES as CATALOGUE, BADGE_FAMILIES as CATALOGUE_FAMILIES, BADGE_TIERS as CATALOGUE_TIERS } from '../badges.js';
import { LEAGUE_TIERS as CATALOGUE_LEAGUE_TIERS } from '../leagues.js';
import { PLACEMENT_GAMES, RANK_TIER_KEYS, SEASON_KEYS } from '../ranks.js';

/**
 * A strict little XML reader: enough to call a drawing well-formed (tags closed in order, attributes quoted and unique,
 * no stray `<` or `&`) and to return its elements for the checks below. Shared has no XML parser dependency.
 */
interface El {
  name: string;
  attrs: Record<string, string>;
  text: string;
  children: El[];
}

function parse(xml: string): El {
  let i = 0;
  const root: El = { name: '#root', attrs: {}, text: '', children: [] };
  const stack: El[] = [root];
  const entity = /&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/iy;
  const textUntil = (end: number): string => {
    const raw = xml.slice(i, end);
    for (let k = 0; k < raw.length; k++) {
      if (raw[k] === '&') {
        entity.lastIndex = k;
        if (!entity.test(raw)) throw new Error(`bare & at ${i + k}`);
      }
      if (raw[k] === '>') throw new Error(`stray > at ${i + k}`);
    }
    return raw;
  };
  while (i < xml.length) {
    const lt = xml.indexOf('<', i);
    const top = stack[stack.length - 1] as El;
    if (lt === -1) {
      if (xml.slice(i).trim()) throw new Error('text after the root element');
      break;
    }
    if (lt > i) top.text += textUntil(lt);
    i = lt;
    if (xml.startsWith('</', i)) {
      const m = /^<\/([A-Za-z][\w:-]*)\s*>/.exec(xml.slice(i));
      if (!m) throw new Error(`bad closing tag at ${i}`);
      const open = stack.pop();
      if (!open || open.name !== m[1]) throw new Error(`</${m[1]}> closes <${open?.name}>`);
      i += m[0].length;
      continue;
    }
    const m = /^<([A-Za-z][\w:-]*)((?:\s+[A-Za-z][\w:-]*="[^"<]*")*)\s*(\/?)>/.exec(xml.slice(i));
    if (!m) throw new Error(`bad tag at ${i}: ${xml.slice(i, i + 40)}`);
    const attrs: Record<string, string> = {};
    for (const a of (m[2] ?? '').matchAll(/([A-Za-z][\w:-]*)="([^"]*)"/g)) {
      const [, k, v] = a as unknown as [string, string, string];
      if (k in attrs) throw new Error(`attribute ${k} twice on <${m[1]}>`);
      attrs[k] = v;
    }
    const el: El = { name: m[1] as string, attrs, text: '', children: [] };
    top.children.push(el);
    if (!m[3]) stack.push(el);
    i += m[0].length;
  }
  if (stack.length !== 1) throw new Error(`<${stack[stack.length - 1]?.name}> never closed`);
  if (root.children.length !== 1) throw new Error('not exactly one root element');
  return root.children[0] as El;
}

function walk(el: El, visit: (e: El) => void): void {
  visit(el);
  for (const c of el.children) walk(c, visit);
}

/** Only what react-native-svg's SvgXml draws the same as a browser. */
const ALLOWED = new Set(['svg', 'title', 'defs', 'g', 'path', 'circle', 'ellipse', 'rect', 'linearGradient', 'radialGradient', 'stop', 'clipPath']);

/** Every structural rule a drawing must keep. Problems are collected and asserted once, since a page of badges has thousands of attributes. */
function checkSvg(svg: string, size: number): Set<string> {
  const problems: string[] = [];
  const root = parse(svg);
  const want = (ok: boolean, what: string): void => {
    if (!ok) problems.push(what);
  };
  want(root.name === 'svg', 'root is not <svg>');
  want(root.attrs.xmlns === 'http://www.w3.org/2000/svg', 'no SVG namespace');
  want(root.attrs.width === String(size) && root.attrs.height === String(size), `size is ${root.attrs.width}×${root.attrs.height}, not ${size}`);
  want(root.attrs.viewBox === '0 0 120 120', `viewBox ${root.attrs.viewBox}`);
  want(root.attrs.role === 'img', 'no role="img"');
  // the accessible label: a non-empty <title> first, which aria-labelledby names
  const title = root.children[0];
  want(title?.name === 'title' && title.text.trim().length > 0, 'no <title> first');
  want(Boolean(title?.attrs.id) && root.attrs['aria-labelledby'] === title?.attrs.id, 'aria-labelledby does not name the title');

  const ids = new Set<string>();
  const refs: string[] = [];
  walk(root, (e) => {
    want(ALLOWED.has(e.name), `<${e.name}> is not drawn the same everywhere`);
    for (const [k, v] of Object.entries(e.attrs)) {
      want(!k.startsWith('on'), `event handler ${k}`);
      want(!/href$/i.test(k), `link attribute ${k}`);
      for (const m of v.matchAll(/url\(([^)]*)\)/g)) {
        want(m[1]?.startsWith('#') === true, `external url(${m[1]})`);
        refs.push((m[1] ?? '').slice(1));
      }
      if (k !== 'xmlns') want(!/NaN|Infinity|undefined|null/.test(v), `${k}="${v}" on <${e.name}>`);
    }
    if (e.attrs.id) {
      want(!ids.has(e.attrs.id), `id ${e.attrs.id} twice`);
      ids.add(e.attrs.id);
    }
  });
  for (const r of refs) want(ids.has(r), `url(#${r}) points at nothing`);
  // nothing reaches outside the drawing, however it is spelled
  const outside = svg.replace('xmlns="http://www.w3.org/2000/svg"', '');
  want(!/https?:|\/\/|<image|<script|<style|<foreignObject|<use|<text|data:|javascript:/i.test(outside), 'reaches outside the drawing');
  expect(problems).toEqual([]);
  return ids;
}

const TIERS: readonly BadgeTier[] = [1, 2, 3, 4];

/**
 * The pips in a drawing: small circles with an edge. A lit pip is a raised bead with its own gradient, an unlit one an
 * empty socket, so the count is told by shape and not only colour.
 */
function pipsOf(svg: string): { lit: number; all: number } {
  let lit = 0;
  let all = 0;
  walk(parse(svg), (e) => {
    if (e.name !== 'circle' || !e.attrs.stroke || Number(e.attrs.r) > 8) return;
    all += 1;
    if (/^url\(#[\w-]*pip\d+\)$/.test(e.attrs.fill ?? '')) lit += 1;
  });
  return { lit, all };
}

/**
 * The division stones under a crest: small diamonds with an edge. A lit one has its own gradient, an empty one is a
 * faint setting, so the count is told by shape and fill and not only colour.
 */
function stonesOf(svg: string): { lit: number; all: number } {
  let lit = 0;
  let all = 0;
  walk(parse(svg), (e) => {
    if (e.name !== 'path' || !e.attrs.stroke) return;
    if (/^url\(#[\w-]*pip\d+\)$/.test(e.attrs.fill ?? '')) {
      lit += 1;
      all += 1;
    } else if (e.attrs['fill-opacity'] === '0.25') all += 1;
  });
  return { lit, all };
}
/** A crest's glow: a radial fade to nothing behind it, in a colour — the shadow under every crest is black. */
function glows(svg: string): number {
  let count = 0;
  walk(parse(svg), (e) => {
    if (e.name !== 'radialGradient' || e.attrs.gradientUnits !== 'userSpaceOnUse') return;
    if (e.children.at(-1)?.attrs['stop-opacity'] === '0' && e.children[0]?.attrs['stop-color'] !== '#000000') count += 1;
  });
  return count;
}
/** A crest's feathers — its wings — each one three curved edges: up to its rounded tip, round it, and back; a mirrored pair shares a path. */
function blades(svg: string): number {
  let count = 0;
  walk(parse(svg), (e) => {
    if (e.name === 'path' && /^(M[^QLZ]+Q[^QLZ]+Q[^QLZ]+Q[^QLZ]+Z){2}$/.test(e.attrs.d ?? '')) count += 2;
  });
  return count;
}
/** What is cut into a crest's stone: its glyph, in its own white. */
const hasGlyph = (svg: string): boolean => /(fill|stroke)="url\(#[\w-]*gl\d+\)"/.test(svg);

/** Paths that are only a run of ten or more small diamonds: a kilim band's eyes. */
/**
 * The number under a large badge: the faces of its chunky figures, round pen strokes with their own gradient. Each
 * figure starts a new subpath, so counting moves counts figures.
 */
function figuresOf(svg: string): number {
  let count = 0;
  walk(parse(svg), (e) => {
    if (e.name === 'path' && e.attrs['stroke-linecap'] === 'round' && /^url\(#[\w-]*nf\d+\)$/.test(e.attrs.stroke ?? '')) count += (e.attrs.d ?? '').split('M').length - 1;
  });
  return count;
}
/** How many elements a drawing has: a measure of how much detail it carries. */
function elements(svg: string): number {
  let count = 0;
  walk(parse(svg), () => {
    count += 1;
  });
  return count;
}

describe('the checks themselves', () => {
  it('reject a drawing that is broken, unlabelled or reaches outside', () => {
    const good = badgeSvg({ key: 'agir' });
    expect(() => checkSvg(good, 96)).not.toThrow();
    expect(() => checkSvg(good.replace('</svg>', ''), 96)).toThrow();
    expect(() => checkSvg(good.replace('</linearGradient>', '</defs>'), 96)).toThrow();
    expect(() => checkSvg(good.replace(/<title[^<]*<\/title>/, ''), 96)).toThrow();
    expect(() => checkSvg(good.replace('</svg>', '<image href="https://example.org/a.png"/></svg>'), 96)).toThrow();
    expect(() => checkSvg(good.replace(/url\(#[^)]+\)/, 'url(https://example.org/a.svg#g)'), 96)).toThrow();
    expect(() => checkSvg(good.replace(/url\(#([^)]+)\)/, 'url(#missing)'), 96)).toThrow();
    expect(() => checkSvg(good.replace('<path ', '<path d2="NaN" '), 96)).toThrow();
    expect(() => checkSvg(good, 64)).toThrow();
  });
});

describe('the badge catalogue the art draws', () => {
  it('has the 62 badge types of the catalogue, in their seven families', () => {
    expect(BADGE_KEYS).toHaveLength(62);
    const count = (family: string): number => BADGE_KEYS.filter((k) => badgeArt(k).family === family).length;
    expect(BADGE_FAMILIES.map(count)).toEqual([11, 8, 10, 8, 5, 10, 10]);
    expect(new Set(BADGE_KEYS).size).toBe(62);
    for (const key of BADGE_KEYS) expect(key).toMatch(/^[a-z][a-z-]*$/);
  });

  it('is the catalogue itself, not a copy of it', () => {
    expect(BADGE_KEYS).toEqual(CATALOGUE.map((b) => b.key));
    expect(BADGE_FAMILIES).toEqual(CATALOGUE_FAMILIES);
    for (const b of CATALOGUE) expect(BADGES[b.key], b.key).toEqual({ family: b.family, name: b.nameKu, tiers: b.tiers.length, milestones: b.tiers });
    expect(RANK_TIERS).toEqual(RANK_TIER_KEYS);
    expect(LEAGUE_TIERS).toEqual(CATALOGUE_LEAGUE_TIERS);
    expect(SEASONS).toEqual(SEASON_KEYS);
    // the art counts tiers 1–4 and has four metals: the catalogue's tiers are those four
    expect(CATALOGUE_TIERS).toHaveLength(4);
    for (const b of CATALOGUE) expect([1, 4], b.key).toContain(b.tiers.length);
  });

  it('has a symbol for every badge of the catalogue, and none for a badge it does not have', () => {
    expect(CATALOGUE.filter((b) => !hasBadgeGlyph(b.key)).map((b) => b.key), 'catalogue badges with no symbol').toEqual([]);
    for (const tier of RANK_TIERS) expect(isBadgeKey(RANK_BADGE[tier]), `${tier} has a ranked badge`).toBe(true);
    // the generated glyphs are the catalogue's, and the "?" every secret shows until it is found
    expect(Object.keys(BADGE_GLYPHS).filter((k) => !isBadgeKey(k)), 'glyphs for no catalogue badge').toEqual(['secret']);
    expect(GLYPH_VIEWBOX).toBe(256);
    for (const [key, paths] of Object.entries(BADGE_GLYPHS)) {
      expect(paths.length, key).toBeGreaterThan(0);
      // an empty or truncated path draws nothing at all, which reads as a blank badge rather than as an error
      for (const d of paths) expect(d.startsWith('M') && d.length > 20, `${key}: ${d.slice(0, 12)}`).toBe(true);
    }
    // the flat glyphs left are the seasons' marks on a season's emblem
    expect(Object.keys(SEASON_ICONS).sort()).toEqual([...SEASONS].sort());
  });
});

describe('badgeSvg', () => {
  it.each(BADGE_KEYS)('draws %s at every tier, in every state, large and small, as valid SVG', (key) => {
    for (const tier of TIERS) {
      for (const size of [32, 96]) {
        checkSvg(badgeSvg({ key, tier, size }), size);
        checkSvg(badgeSvg({ key, tier, size, state: 'locked' }), size);
      }
    }
    checkSvg(badgeSvg({ key, state: 'secret', size: 64 }), 64);
  });

  it('is deterministic: the same badge is the same string, whatever was drawn in between', () => {
    const first = badgeSvg({ key: 'agir', tier: 3, size: 96 });
    badgeSvg({ key: 'kewe-ciye', size: 40 });
    rankEmblemSvg({ tier: 'lutke', division: 2 });
    expect(badgeSvg({ key: 'agir', tier: 3, size: 96 })).toBe(first);
    for (const key of BADGE_KEYS) expect(badgeSvg({ key, tier: 4 })).toBe(badgeSvg({ key, tier: 4 }));
  });

  it('draws each tier differently, and tells them apart without colour: the number it was earned at, the pips when small', () => {
    for (const key of ['ders', 'agir', 'peyvzan', 'rank-ciya', 'heval', 'newroz'] as BadgeKey[]) {
      const tiers = TIERS.map((tier) => badgeSvg({ key, tier }));
      expect(new Set(tiers).size).toBe(4);
      // large: the tier's milestone in figures, and no pips
      const milestones = badgeArt(key).milestones;
      TIERS.forEach((tier) => {
        const svg = badgeSvg({ key, tier });
        expect(figuresOf(svg), `${key} tier ${tier}`).toBe(String(milestones[tier - 1]).length);
        expect(pipsOf(svg).all, `${key} tier ${tier}`).toBe(0);
      });
      // small and tiny: four pips, as many lit as the tier, and no figures to squint at
      for (const size of [40, 24]) {
        TIERS.forEach((tier) => {
          const svg = badgeSvg({ key, tier, size });
          expect(pipsOf(svg), `${key} tier ${tier} at ${size}`).toEqual({ lit: tier, all: 4 });
          expect(figuresOf(svg)).toBe(0);
        });
      }
      // not yet earned: the first milestone to reach, quietly; small, four empty sockets
      expect(figuresOf(badgeSvg({ key, state: 'locked' }))).toBe(String(milestones[0]).length);
      expect(pipsOf(badgeSvg({ key, state: 'locked', size: 40 }))).toEqual({ lit: 0, all: 4 });
    }
    // "every unit of the course" is a star, not a figure
    expect(figuresOf(badgeSvg({ key: 'rewi', tier: 4 }))).toBe(0);
    expect(badgeSvg({ key: 'rewi', tier: 4 })).not.toBe(badgeSvg({ key: 'rewi', tier: 3 }));
    // a single badge has neither
    expect(pipsOf(badgeSvg({ key: 'hemereng' }))).toEqual({ lit: 0, all: 0 });
    expect(figuresOf(badgeSvg({ key: 'hemereng' }))).toBe(0);
  });

  it('gives single badges no pips and the same look whatever tier is asked for', () => {
    expect(badgeSvg({ key: 'hemereng', tier: 1 })).toBe(badgeSvg({ key: 'hemereng', tier: 4 }));
    expect(badgeSvg({ key: 'cihgirti' })).not.toBe(badgeSvg({ key: 'cihgirti', tiers: 4, tier: 2 }));
  });

  it('draws not-yet-earned and secret badges differently from earned ones', () => {
    for (const key of ['agir', 'tire-rast'] as BadgeKey[]) {
      const earned = badgeSvg({ key });
      expect(badgeSvg({ key, state: 'locked' })).not.toBe(earned);
      expect(badgeSvg({ key, state: 'secret' })).not.toBe(earned);
    }
    // a secret not yet found gives nothing away: every secret looks the same
    const secrets = BADGE_KEYS.filter((k) => badgeArt(k).family === 'secret').map((key) =>
      badgeSvg({ key, state: 'secret', idPrefix: 'x' }).replace(/<title[^<]*<\/title>/, ''),
    );
    expect(new Set(secrets.map((s) => s.replace(/<circle[^>]*fill-opacity[^>]*\/>/g, ''))).size).toBe(1);
  });

  it('is one piece with one symbol pressed into it, in the badge’s own colour, and in greys until it is earned', () => {
    /** Every colour a drawing names, but for the white of its lights and the black of its shadow. */
    const colours = (svg: string): string[] => [...new Set(svg.match(/#[0-9a-f]{6}/g) ?? [])].filter((c) => c !== '#ffffff' && c !== '#000000');
    const isGrey = (hex: string): boolean => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
      return Math.max(r, g, b) - Math.min(r, g, b) <= 32;
    };
    for (const key of ['agir', 'rank-ciya', 'newroz', 'tire-rast'] as BadgeKey[]) {
      const symbol = (BADGE_GLYPHS[key] ?? []).join('');
      expect(symbol.length, key).toBeGreaterThan(20);
      // the same symbol large, small and not yet earned
      expect(badgeSvg({ key }), key).toContain(symbol);
      expect(badgeSvg({ key, size: 40 }), key).toContain(symbol);
      expect(badgeSvg({ key, state: 'locked' }), key).toContain(symbol);
      // earned it is in colour; not yet earned, every colour on it is a grey
      expect(colours(badgeSvg({ key })).some((c) => !isGrey(c)), key).toBe(true);
      expect(colours(badgeSvg({ key, state: 'locked' })).filter((c) => !isGrey(c)), key).toEqual([]);
      // a secret not yet found shows the "?" and nothing of what it hides
      expect(badgeSvg({ key, state: 'secret' }), key).not.toContain(symbol);
      expect(badgeSvg({ key, state: 'secret' }), key).toContain((BADGE_GLYPHS.secret ?? []).join(''));
    }
    // each badge has a colour of its own: a family's row is a row of colours
    for (const family of BADGE_FAMILIES) {
      const faces = BADGE_KEYS.filter((k) => badgeArt(k).family === family).map((key) => colours(badgeSvg({ key, idPrefix: 'x' })).join(' '));
      expect(new Set(faces).size, family).toBeGreaterThanOrEqual(5);
    }
  });

  it('gives every family a soft, symmetrical silhouette: every outward corner rounded', () => {
    for (const family of BADGE_FAMILIES) {
      const body = SHAPES[family].body;
      if (body.kind === 'circle') continue;
      const { vertices: v, radii } = body.shape;
      const area = v.reduce((sum, p, i) => {
        const q = v[(i + 1) % v.length] as readonly [number, number];
        return sum + p[0] * q[1] - q[0] * p[1];
      }, 0);
      v.forEach((p, i) => {
        const a = v[(i - 1 + v.length) % v.length] as readonly [number, number];
        const b = v[(i + 1) % v.length] as readonly [number, number];
        const outward = ((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) * area > 0;
        if (outward) expect(radii[i], `${family} corner ${i}`).toBeGreaterThanOrEqual(7);
      });
      const key = ([x, y]: readonly [number, number]): string => `${x.toFixed(3)},${y.toFixed(3)}`;
      const points = new Set(v.map(key));
      // the leaf lies on the diagonal, so it is itself turned half round; the rest are their own mirror image
      for (const [x, y] of v) expect(points.has(key(family === 'friends' ? [120 - x, 112 - y] : [120 - x, y])), `${family} ${x},${y}`).toBe(true);
    }
  });

  it('respects the size it is asked for, and draws a small version under the threshold', () => {
    for (const size of [24, 32, 48, 55.5, 56, 96, 128, 256]) checkSvg(badgeSvg({ key: 'heval', tier: 2, size }), size);
    const small = badgeSvg({ key: 'heval', tier: 3, size: SMALL_BADGE - 1 });
    const large = badgeSvg({ key: 'heval', tier: 3, size: SMALL_BADGE });
    expect(small.replace(/width="\d+(\.\d+)?" height="\d+(\.\d+)?"/, '')).not.toBe(large.replace(/width="\d+" height="\d+"/, ''));
  });

  it('keeps a small badge to its piece, symbol and pips: the shadow under it goes, and then the gloss', () => {
    for (const key of ['ders', 'agir', 'rank-lutke', 'newroz'] as BadgeKey[]) {
      const large = badgeSvg({ key, tier: 4 });
      const tiny = badgeSvg({ key, tier: 4, size: TINY_BADGE - 8 });
      const small = badgeSvg({ key, tier: 4, size: SMALL_BADGE - 8 });
      const lights = (svg: string): number => (svg.match(/<radialGradient/g) ?? []).length;
      expect(lights(tiny), key).toBeLessThan(lights(large));
      expect(elements(tiny), key).toBeLessThan(elements(small));
      expect(elements(small), key).toBeLessThan(elements(large));
    }
  });

  it('labels itself, and escapes a caller’s label', () => {
    expect(badgeSvg({ key: 'agir', tier: 3 })).toContain('<title id="');
    expect(badgeSvg({ key: 'agir', tier: 3 })).toMatch(/>Agir · Zêr<\/title>/);
    expect(badgeSvg({ key: 'agir', state: 'locked' })).toMatch(/>Agir · not earned yet<\/title>/);
    expect(badgeSvg({ key: 'tire-rast', state: 'secret' })).toMatch(/>Secret badge<\/title>/);
    const svg = badgeSvg({ key: 'agir', title: 'Fire & <b>"streak"</b>' });
    checkSvg(svg, 96);
    expect(svg).toContain('Fire &amp; &lt;b&gt;&quot;streak&quot;&lt;/b&gt;');
  });

  it('has a glint for Zêr and Firûze, and for the badges with a single tier, drawn as its own layer', () => {
    expect(TIERS.map((tier) => badgeShines('ders', tier))).toEqual([false, false, true, true]);
    expect(badgeShines('hemereng')).toBe(true);
    expect(badgeShines('newroz', 4)).toBe(true);
    expect(badgeShines('newroz', 2)).toBe(false);
    expect(badgeShines('vegera')).toBe(true);
    expect(badgeShines('night-owl' as BadgeKey)).toBe(false);
    for (const family of BADGE_FAMILIES) {
      const key = BADGE_KEYS.find((k) => badgeArt(k).family === family) as BadgeKey;
      const frames = [0, 0.25, 0.5, 0.75, 1].map((phase) => badgeShineSvg({ key, phase, size: 96 }));
      for (const svg of frames) checkSvg(svg, 96);
      expect(new Set(frames).size).toBe(5);
      expect(badgeShineSvg({ key, phase: 0.25 })).toBe(frames[1]);
    }
    expect(() => badgeShineSvg({ key: 'agir', phase: 1.5 })).toThrow(RangeError);
    expect(() => badgeShineSvg({ key: 'agir', phase: Number.NaN })).toThrow(RangeError);
  });

  it('says its own colour for what an app draws round it, and gives nothing away before it is earned or found', () => {
    expect(badgeColour('agir')).toMatch(/^#[0-9a-f]{6}$/);
    expect(badgeSvg({ key: 'agir' })).toContain(badgeColour('agir'));
    expect(badgeColour('agir')).not.toBe(badgeColour('ders'));
    // not yet earned: the same grey for every badge; a secret not yet found: the same violet
    expect(badgeColour('agir', 'locked')).toBe(badgeColour('ders', 'locked'));
    expect(badgeColour('mirari', 'secret')).toBe(badgeColour('tire-rast', 'secret'));
    expect(() => badgeColour('night-owl' as BadgeKey)).toThrow(RangeError);
  });

  it('refuses what it cannot draw', () => {
    expect(() => badgeSvg({ key: 'night-owl' as BadgeKey })).toThrow(RangeError);
    expect(() => badgeSvg({ key: 'agir', tier: 5 as BadgeTier })).toThrow(RangeError);
    expect(() => badgeSvg({ key: 'agir', size: 0 })).toThrow(RangeError);
    expect(() => badgeSvg({ key: 'agir', size: Number.NaN })).toThrow(RangeError);
    expect(() => badgeSvg({ key: 'agir', idPrefix: 'a b"' })).toThrow(RangeError);
  });
});

describe('the streak’s medals', () => {
  it('draws the medal and a day’s two medals as valid, self-contained pictures at the sizes the apps show them', () => {
    for (const size of [24, 36, 44, 96, 132, 200]) {
      checkSvg(streakMedalSvg({ size }), size);
      checkSvg(dayMedalSvg({ kind: 'learned', size }), size);
      checkSvg(dayMedalSvg({ kind: 'frozen', size }), size);
    }
  });

  it('draws the same picture every time, with ids that never meet another’s on the page', () => {
    expect(streakMedalSvg({ size: 96 })).toBe(streakMedalSvg({ size: 96 }));
    const all = [streakMedalSvg(), dayMedalSvg({ kind: 'learned' }), dayMedalSvg({ kind: 'frozen' })];
    const ids = all.map((svg) => [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
    expect(new Set(ids.flat()).size).toBe(ids.flat().length);
    expect(streakMedalSvg({ idPrefix: 'mine' })).toContain('id="mine');
  });

  it('tells a day learned from a day a freeze kept by its sign, not only its colour: a laurel, a snowflake', () => {
    const snow = (BADGE_GLYPHS.zivistan ?? []).join('');
    expect(dayMedalSvg({ kind: 'frozen' })).toContain(snow);
    expect(dayMedalSvg({ kind: 'learned' })).not.toContain(snow);
    // the laurel is the medal's own: the same on a learned day as on the medal a streak is handed
    const leaves = (svg: string): number => Math.max(...[...svg.matchAll(/ d="([^"]*)"/g)].map((m) => (m[1]!.match(/Z/g) ?? []).length));
    expect(leaves(dayMedalSvg({ kind: 'learned' }))).toBe(leaves(streakMedalSvg()));
    expect(leaves(streakMedalSvg())).toBe(20);
  });

  it('draws the medal unlit as the same medal in greys: the same shapes, so one laid on the other only changes colour', () => {
    const shapes = (svg: string): string[] => [...svg.matchAll(/ d="([^"]*)"/g)].map((m) => m[1]!);
    const lit = streakMedalSvg({ idPrefix: 'x' });
    const unlit = streakMedalSvg({ idPrefix: 'x', unlit: true });
    checkSvg(unlit, 96);
    expect(shapes(unlit)).toEqual(shapes(lit));
    expect(unlit).not.toBe(lit);
    const colours = (svg: string): string[] => [...new Set(svg.match(/#[0-9a-f]{6}/g) ?? [])].filter((c) => c !== '#ffffff' && c !== '#000000');
    for (const hex of colours(unlit)) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
      expect(Math.max(r, g, b) - Math.min(r, g, b), hex).toBeLessThanOrEqual(32);
    }
    // two on one page keep ids of their own
    expect(streakMedalSvg({ unlit: true })).not.toContain(/ id="([^"]+)"/.exec(streakMedalSvg())![1]!);
  });

  it('labels itself, takes a caller’s label, and refuses what it cannot draw', () => {
    expect(streakMedalSvg()).toMatch(/>Streak<\/title>/);
    expect(dayMedalSvg({ kind: 'frozen', title: 'Tuesday, kept by a freeze' })).toMatch(/>Tuesday, kept by a freeze<\/title>/);
    expect(() => dayMedalSvg({ kind: 'missed' as never })).toThrow(RangeError);
    expect(() => streakMedalSvg({ size: 0 })).toThrow(RangeError);
  });
});

describe('ids across drawings', () => {
  it('never collide between two different drawings on one page', () => {
    const owner = new Map<string, string>();
    const drawings = [
      ...BADGE_KEYS.flatMap((key) => TIERS.map((tier) => badgeSvg({ key, tier }))),
      ...BADGE_KEYS.map((key) => badgeSvg({ key, state: 'locked', size: 40 })),
      ...RANK_TIERS.flatMap((tier) => [rankEmblemSvg({ tier }), rankEmblemSvg({ tier, division: 1 }), rankEmblemSvg({ tier, size: 40 })]),
      ...LEAGUE_TIERS.map((tier) => leagueEmblemSvg({ tier })),
      ...RANK_TIERS.flatMap((tier) => [seasonFrameSvg({ tier }), seasonFrameSvg({ tier, shine: true }), seasonFrameShineSvg({ tier })]),
      ...RANK_TIERS.map((tier) => rankEmblemSvg({ tier, season: { name: 'payiz', year: 2026 } })),
      ...BADGE_FAMILIES.map((family) => badgeShineSvg({ key: BADGE_KEYS.find((k) => badgeArt(k).family === family) as BadgeKey })),
    ];
    for (const svg of new Set(drawings)) {
      walk(parse(svg), (e) => {
        if (!e.attrs.id) return;
        const seen = owner.get(e.attrs.id);
        expect(seen === undefined || seen === svg, `id ${e.attrs.id} in two drawings`).toBe(true);
        owner.set(e.attrs.id, svg);
      });
    }
  });

  it('uses the caller’s prefix when given one', () => {
    const svg = badgeSvg({ key: 'diyari', tier: 2, idPrefix: 'gift-a' });
    walk(parse(svg), (e) => {
      if (e.attrs.id) expect(e.attrs.id.startsWith('gift-a')).toBe(true);
    });
  });
});

describe('rankEmblemSvg', () => {
  it('draws every tier with and without each division, large and small', () => {
    for (const tier of RANK_TIERS) {
      for (const division of [undefined, 3, 2, 1] as const) {
        for (const size of [32, 128]) checkSvg(rankEmblemSvg({ tier, division, size }), size);
      }
    }
  });

  it('is deterministic and draws each tier and division differently', () => {
    const all = RANK_TIERS.flatMap((tier) => ([3, 2, 1] as const).map((division) => rankEmblemSvg({ tier, division })));
    expect(all).toEqual(RANK_TIERS.flatMap((tier) => ([3, 2, 1] as const).map((division) => rankEmblemSvg({ tier, division }))));
    // Stêrk has no divisions, so its three are one
    expect(new Set(all).size).toBe(5 * 3 + 1);
  });

  it('names the tier, the division and the meaning', () => {
    expect(rankEmblemSvg({ tier: 'ciya', division: 2 })).toMatch(/>Çiya II \(Mountain\)<\/title>/);
    expect(rankEmblemSvg({ tier: 'dest', division: 3 })).toMatch(/>Deşt III \(Plain\)<\/title>/);
    expect(rankEmblemSvg({ tier: 'sterk', division: 1 })).toMatch(/>Stêrk \(Star\)<\/title>/);
  });

  it('counts the division in stones under the crest: one lit for III, two for II, three for I', () => {
    for (const tier of RANK_TIERS.filter((t) => t !== 'sterk')) {
      for (const division of [3, 2, 1] as const) expect(stonesOf(rankEmblemSvg({ tier, division })), `${tier} ${division}`).toEqual({ lit: 4 - division, all: 3 });
      expect(stonesOf(rankEmblemSvg({ tier }))).toEqual({ lit: 0, all: 0 });
      // small, the stones give way to a bigger crest; the app writes the division beside it
      expect(stonesOf(rankEmblemSvg({ tier, division: 1, size: SMALL_EMBLEM - 1 }))).toEqual({ lit: 0, all: 0 });
    }
    expect(stonesOf(rankEmblemSvg({ tier: 'sterk', division: 1 }))).toEqual({ lit: 0, all: 0 });
  });

  it('grows its setting with every tier, and keeps the light for the top two', () => {
    // a lone stone at the foot, the full crest at the top: each tier has more feathers than the one under it
    const setting = RANK_TIERS.map((tier) => blades(rankEmblemSvg({ tier })));
    expect(setting[0]).toBe(0);
    for (let i = 1; i < setting.length; i++) expect(setting[i], RANK_TIERS[i]).toBeGreaterThan(setting[i - 1] as number);
    expect(RANK_TIERS.map((tier) => glows(rankEmblemSvg({ tier })) > 0)).toEqual([false, false, false, false, true, true]);
    // each stone has the place it is named for cut into it
    for (const tier of RANK_TIERS) expect(hasGlyph(rankEmblemSvg({ tier })), tier).toBe(true);
  });

  it('draws less as it gets smaller: the fine things go first, then the stone’s table and its glyph', () => {
    for (const tier of RANK_TIERS) {
      const large = rankEmblemSvg({ tier, size: 128 });
      const small = rankEmblemSvg({ tier, size: SMALL_EMBLEM - 8 });
      const tiny = rankEmblemSvg({ tier, size: TINY_EMBLEM - 8 });
      expect(elements(small), tier).toBeLessThan(elements(large));
      expect(elements(tiny), tier).toBeLessThan(elements(small));
      expect(tiny.length, tier).toBeLessThan(large.length);
      expect(hasGlyph(tiny), tier).toBe(false);
    }
  });

  it('refuses an unknown tier or division', () => {
    expect(() => rankEmblemSvg({ tier: 'bronze' as never })).toThrow(RangeError);
    expect(() => rankEmblemSvg({ tier: 'gir', division: 4 as never })).toThrow(RangeError);
  });

  it('draws the placement emblem, counting the games played', () => {
    const all = [0, 1, 2, 3, 4, 5].map((done) => placementEmblemSvg({ done }));
    expect(new Set(all).size).toBe(6);
    all.forEach((svg) => checkSvg(svg, 128));
    checkSvg(placementEmblemSvg({ done: 2, size: 32 }), 32);
    expect(placementEmblemSvg({ done: 2 })).toMatch(/>Placing 2\/5<\/title>/);
    expect(placementEmblemSvg({ done: 2 })).toBe(all[2]);
    expect(PLACEMENT_GAMES).toBe(5);
    // five stones under it, as many lit as games played; small, the stones go but the stone's own facets still count
    all.forEach((svg, done) => expect(stonesOf(svg)).toEqual({ lit: done, all: 5 }));
    const small = [0, 1, 2, 3, 4, 5].map((done) => placementEmblemSvg({ done, size: 24, idPrefix: 'p' }));
    expect(new Set(small).size).toBe(6);
    small.forEach((svg) => expect(stonesOf(svg).all).toBe(0));
    expect(() => placementEmblemSvg({ done: 6 })).toThrow(RangeError);
    expect(() => placementEmblemSvg({ done: 1.5 })).toThrow(RangeError);
  });

  it('draws a season’s emblem with the season’s mark in place of the division', () => {
    for (const tier of RANK_TIERS) {
      for (const name of SEASONS) {
        const svg = rankEmblemSvg({ tier, season: { name, year: 2027 } });
        checkSvg(svg, 128);
        expect(svg).not.toBe(rankEmblemSvg({ tier }));
      }
    }
    // a season is told apart by its glyph and its year, and the division gives way to it
    const spring27 = rankEmblemSvg({ tier: 'ciya', season: { name: 'bihar', year: 2027 } });
    expect(rankEmblemSvg({ tier: 'ciya', season: { name: 'bihar', year: 2028 } })).not.toBe(spring27);
    expect(rankEmblemSvg({ tier: 'ciya', season: { name: 'havin', year: 2027 } })).not.toBe(spring27);
    expect(rankEmblemSvg({ tier: 'ciya', division: 1, season: { name: 'bihar', year: 2027 } })).toBe(spring27);
    expect(spring27).toMatch(/>Çiya \(Mountain\) · Bihar 2027<\/title>/);
    expect(() => rankEmblemSvg({ tier: 'ciya', season: { name: 'monsoon' as never, year: 2027 } })).toThrow(RangeError);
    expect(() => rankEmblemSvg({ tier: 'ciya', season: { name: 'bihar', year: 27 } })).toThrow(RangeError);
  });
});

describe('leagueEmblemSvg', () => {
  // The lone drop stands on the canvas's foot at the smallest size, where its shadow's radius must not go below zero.
  it('never writes a gradient with a radius below nought, at any size', () => {
    for (const tier of LEAGUE_TIERS) {
      for (const size of [24, 32, 40, 56, 72, 96, 128, 160]) expect(leagueEmblemSvg({ tier, size }), `${tier} at ${size}`).not.toMatch(/<radialGradient[^>]*\sr="-/);
    }
  });

  it('draws every water tier, large and small, differently and deterministically', () => {
    const all = LEAGUE_TIERS.map((tier) => leagueEmblemSvg({ tier }));
    expect(new Set(all).size).toBe(6);
    for (const tier of LEAGUE_TIERS) {
      for (const size of [32, 128]) checkSvg(leagueEmblemSvg({ tier, size }), size);
      expect(leagueEmblemSvg({ tier })).toBe(leagueEmblemSvg({ tier }));
    }
    expect(leagueEmblemSvg({ tier: 'okyanus' })).toMatch(/>Okyanûs \(Ocean\)<\/title>/);
    // smaller, less: the tiny size keeps the outline and loses the stone's table and its glyph
    for (const tier of LEAGUE_TIERS) {
      expect(elements(leagueEmblemSvg({ tier, size: 24 })), tier).toBeLessThan(elements(leagueEmblemSvg({ tier })));
      expect(hasGlyph(leagueEmblemSvg({ tier })), tier).toBe(true);
      expect(hasGlyph(leagueEmblemSvg({ tier, size: 24 })), tier).toBe(false);
    }
    // the setting grows from a lone drop to the ocean's full crest, and the sea and the ocean glow
    const setting = LEAGUE_TIERS.map((tier) => blades(leagueEmblemSvg({ tier })));
    expect(setting[0]).toBe(0);
    for (let i = 1; i < setting.length; i++) expect(setting[i], LEAGUE_TIERS[i]).toBeGreaterThan(setting[i - 1] as number);
    expect(LEAGUE_TIERS.map((tier) => glows(leagueEmblemSvg({ tier })) > 0)).toEqual([false, false, false, false, true, true]);
    expect(() => leagueEmblemSvg({ tier: 'diamond' as never })).toThrow(RangeError);
  });

  it('draws a league not reached yet as its own outline, flat, with a keyhole and no stone', () => {
    const locked = { body: '#dfe3e8', mark: '#9aa3ad' };
    for (const tier of LEAGUE_TIERS) {
      const svg = leagueEmblemSvg({ tier, locked, size: 64 });
      checkSvg(svg, 64);
      // two groups, the body and then the marks, with no colour of their own inside — so a page recolours each with one rule
      const groups = parse(svg).children.filter((e) => e.name === 'g');
      expect(groups.map((g) => g.attrs.fill)).toEqual(['#dfe3e8', '#9aa3ad']);
      walk(parse(svg), (e) => {
        if (e.name === 'path') expect(['none', undefined], tier).toContain(e.attrs.fill);
      });
      expect(elements(svg), tier).toBeLessThan(elements(leagueEmblemSvg({ tier, size: 64 })) / 3);
    }
    // each keeps its own outline — its cut and its setting — so the ladder still reads from a drop to the ocean
    expect(new Set(LEAGUE_TIERS.map((tier) => leagueEmblemSvg({ tier, locked })))).toHaveProperty('size', 6);
  });
});

describe('seasonFrameSvg', () => {
  it('draws every tier, with and without a still shine, and leaves the middle for the avatar', () => {
    for (const tier of RANK_TIERS) {
      for (const size of [40, 128]) {
        checkSvg(seasonFrameSvg({ tier, size }), size);
        checkSvg(seasonFrameSvg({ tier, size, shine: true }), size);
      }
      expect(seasonFrameSvg({ tier, shine: true })).not.toBe(seasonFrameSvg({ tier }));
      // nothing is painted over the avatar: no filled shape covers the centre
      expect(seasonFrameSvg({ tier })).not.toMatch(/<rect /);
    }
    expect(SEASON_FRAME_INNER).toBeGreaterThan(0.5);
    expect(SEASON_FRAME_INNER).toBeLessThan(0.8);
  });

  it('marks Lûtke and Stêrk as the animated frames, and draws their glint as its own layer', () => {
    expect(RANK_TIERS.filter((t) => SEASON_FRAME_SHINE[t])).toEqual(['lutke', 'sterk']);
    for (const tier of RANK_TIERS) {
      const shine = seasonFrameShineSvg({ tier, size: 96 });
      checkSvg(shine, 96);
      expect(shine).toBe(seasonFrameShineSvg({ tier, size: 96 }));
    }
  });
});

describe('the label', () => {
  /** A caller's title can be anything: markup, quotes, an ampersand, characters XML cannot carry. */
  const nasty = `</title><script>alert("hi")</script> & 'q' \u0007\u0000\ud800 Çiya`;
  const builders: [string, (title: string) => string][] = [
    ['badge', (title) => badgeSvg({ key: 'agir', tier: 2, title })],
    ['rank', (title) => rankEmblemSvg({ tier: 'ciya', division: 2, title })],
    ['season', (title) => rankEmblemSvg({ tier: 'gir', season: { name: 'bihar', year: 2027 }, title })],
    ['placement', (title) => placementEmblemSvg({ done: 2, title })],
    ['league', (title) => leagueEmblemSvg({ tier: 'gol', title })],
    ['frame', (title) => seasonFrameSvg({ tier: 'lutke', title })],
  ];

  it.each(builders)('is escaped in the %s, so it is only ever text', (_name, build) => {
    const svg = build(nasty);
    const size = Number(/width="([\d.]+)"/.exec(svg)?.[1]);
    checkSvg(svg, size);
    expect(svg).not.toMatch(/<script|<\/title><script/);
    const title = parse(svg).children[0];
    expect(title?.name).toBe('title');
    expect(title?.children).toEqual([]);
    expect(title?.text).toBe('&lt;/title&gt;&lt;script&gt;alert(&quot;hi&quot;)&lt;/script&gt; &amp; &apos;q&apos;  Çiya');
    // nothing XML cannot carry: no control characters, no half of a surrogate pair
    expect(svg).not.toMatch(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/);
    expect(/[\ud800-\udfff]/.test(svg.replace(/[\ud800-\udbff][\udc00-\udfff]/g, ''))).toBe(false);
  });

  it('keeps whole characters, emoji and all, and only drops what XML cannot carry', () => {
    expect(escapeXml('Heval 🌸 & <b>')).toBe('Heval 🌸 &amp; &lt;b&gt;');
    expect(escapeXml('a\tb\nc')).toBe('a\tb\nc');
    expect(escapeXml('x\u0001y\ufffez\udc00')).toBe('xyz');
  });
});

describe('light', () => {
  it('never reaches the edge of the square, so no glow shows a hard side', () => {
    const drawings = [
      ...RANK_TIERS.flatMap((tier) => [rankEmblemSvg({ tier }), rankEmblemSvg({ tier, division: 1 }), rankEmblemSvg({ tier, size: 40 }), rankEmblemSvg({ tier, season: { name: 'havin', year: 2026 } })]),
      ...LEAGUE_TIERS.flatMap((tier) => [leagueEmblemSvg({ tier }), leagueEmblemSvg({ tier, size: 40 })]),
      ...RANK_TIERS.flatMap((tier) => [seasonFrameSvg({ tier }), seasonFrameSvg({ tier, size: 40 })]),
      ...TIERS.flatMap((tier) => [badgeSvg({ key: 'agir', tier }), badgeSvg({ key: 'agir', tier, size: 40 })]),
    ];
    for (const svg of drawings) {
      walk(parse(svg), (e) => {
        // A glow is a radial fade to nothing placed on the canvas; a piece's gloss and its shadow use their own shape's box and
        // end where it does.
        if (e.name !== 'radialGradient' || e.attrs.gradientUnits !== 'userSpaceOnUse' || e.children.at(-1)?.attrs['stop-opacity'] !== '0') return;
        const [cx, cy, r] = [Number(e.attrs.cx), Number(e.attrs.cy), Number(e.attrs.r)];
        expect(Math.min(cx - r, cy - r), svg.slice(0, 160)).toBeGreaterThanOrEqual(0);
        expect(Math.max(cx + r, cy + r), svg.slice(0, 160)).toBeLessThanOrEqual(120);
      });
    }
  });
});

describe('weight', () => {
  it('keeps every drawing small enough to inline a page of them', () => {
    // a badge is a few shapes and one glyph; the most detailed glyph sets how heavy one can be
    const badges = Math.max(...BADGE_KEYS.flatMap((key) => TIERS.flatMap((tier) => [badgeSvg({ key, tier }).length, badgeSvg({ key, tier, size: 40 }).length])));
    expect(badges).toBeLessThan(12 * 1024);
    const biggest = Math.max(
      ...RANK_TIERS.map((tier) => rankEmblemSvg({ tier, division: 1 }).length),
      ...LEAGUE_TIERS.map((tier) => leagueEmblemSvg({ tier }).length),
      ...RANK_TIERS.map((tier) => seasonFrameSvg({ tier, shine: true }).length),
      ...RANK_TIERS.map((tier) => rankEmblemSvg({ tier, season: { name: 'payiz', year: 2026 } }).length),
      ...[0, 5].map((done) => placementEmblemSvg({ done }).length),
    );
    expect(biggest).toBeLessThan(16 * 1024);
  });
});

describe('the Hevalo+ seal', () => {
  it('draws a valid, self-contained picture at every size the apps show it, the same every time', () => {
    for (const size of [16, 20, 24, 32, 64]) checkSvg(plusSealSvg({ size }), size);
    expect(plusSealSvg({ size: 24 })).toBe(plusSealSvg({ size: 24 }));
  });

  it('carries the label it is given, and keeps the fine ring and highlight for sizes with room for them', () => {
    expect(plusSealSvg({ size: 24, title: 'Hevalo+ member' })).toContain('>Hevalo+ member</title>');
    expect(plusSealSvg({ size: 24 })).not.toContain('<circle cx="60" cy="60" r="38"');
    expect(plusSealSvg({ size: 64 })).toContain('<circle cx="60" cy="60" r="38"');
  });
});

describe('the currency', () => {
  const SIZES = [13, 15, 20, 26, 36, 64, 160];

  it('draws Zêr as a valid, self-contained picture at every size the apps show it', () => {
    for (const size of SIZES) checkSvg(coinSvg({ size }), size);
  });

  it('draws the same picture every time', () => {
    expect(coinSvg({ size: 30 })).toBe(coinSvg({ size: 30 }));
  });

  it('raises one deer on the coin, its shadow down and to the left, its edges lit where there is room', () => {
    // the deer is one outline, antlers and ears and all, drawn again for each of its layers
    const deerLayers = (svg: string): number => {
      const counts = new Map<string, number>();
      for (const m of svg.matchAll(/ d="([^"]+)"/g)) counts.set(m[1]!, (counts.get(m[1]!) ?? 0) + 1);
      return Math.max(...counts.values());
    };
    // the shadow and the gold
    expect(deerLayers(coinSvg({ size: 26 }))).toBe(2);
    // and, large, the light along its upper edges: the lit copy, the gold clipped to the outline, and the clip itself
    expect(deerLayers(coinSvg({ size: 64 }))).toBe(4);
    expect(coinSvg({ size: 64 })).toContain('transform="translate(-0.9 1.3)"');
    expect(coinSvg({ size: 64 })).toContain('<title');
  });

  it('keeps the fine lines and the sparkle for the sizes with room for them', () => {
    const paths = (svg: string): number => (svg.match(/<path/g) ?? []).length;
    expect(paths(coinSvg({ size: 15 }))).toBeLessThan(paths(coinSvg({ size: 26 })));
    expect(paths(coinSvg({ size: 26 }))).toBeLessThan(paths(coinSvg({ size: 64 })));
  });
});

describe('the word sets’ pictures', () => {
  it('draws a valid, self-contained picture for every set and for the alphabet, at the cards’ size and larger', () => {
    for (const set of WORD_SET_IDS) {
      for (const size of [44, 120]) checkSvg(wordSetSvg({ set, size }), size);
    }
    for (const script of ['latin', 'arabic'] as const) {
      for (const size of [44, 120]) checkSvg(wordSetSvg({ set: 'letters', script, size }), size);
    }
  });

  it('writes the alphabet’s first letters on its blocks in the reader’s script, with pe’s three dots and be’s one', () => {
    const latin = wordSetSvg({ set: 'letters', size: 44 });
    const arabic = wordSetSvg({ set: 'letters', script: 'arabic', size: 44 });
    expect(latin).not.toBe(arabic);
    expect(wordSetSvg({ set: 'letters', script: 'latin', size: 44 })).toBe(latin);
    // the letters are pen strokes, never text
    for (const svg of [latin, arabic]) expect(svg).not.toMatch(/<text/);
    expect((latin.match(/<circle/g) ?? []).length).toBe(0);
    expect((arabic.match(/<circle/g) ?? []).length).toBe(4);
  });

  it('gives every set its own picture, the same every time, with ids that never meet another set’s', () => {
    const svgs = WORD_SET_IDS.map((set) => wordSetSvg({ set, size: 44 }));
    expect(new Set(svgs).size).toBe(WORD_SET_IDS.length);
    expect(wordSetSvg({ set: 'months', size: 44 })).toBe(svgs[WORD_SET_IDS.indexOf('months')]);
    const seen = new Set<string>();
    for (const svg of svgs) {
      for (const [, id] of svg.matchAll(/ id="([^"]+)"/g)) {
        expect(seen.has(id!), id).toBe(false);
        seen.add(id!);
      }
    }
  });

  it('counts the numbers on the abacus instead of writing them, one bead, then two, then three', () => {
    // each bead is three ellipses: its edge, its face and its spot of light
    expect((wordSetSvg({ set: 'numbers', size: 44 }).match(/<ellipse/g) ?? []).length).toBe(6 * 3);
  });
});

describe('the games’ emblems', () => {
  // every game Learn's Games page can list: the three with pages of their own, and the registry's games
  const LISTED = ['peyvok', 'rhyme', 'race', 'memory-thief', 'detective', 'last-letter', 'impostor', 'who-am-i', 'quiz', 'cloud-flight'];

  it('draws a valid, self-contained emblem for every game, small and large', () => {
    for (const size of [40, 84, 148]) for (const game of GAME_EMBLEMS) checkSvg(gameEmblemSvg({ game, size }), size);
  });

  it('has an emblem of its own for every game on the page, and no two alike', () => {
    expect([...GAME_EMBLEMS].sort()).toEqual([...LISTED].sort());
    const strip = (svg: string): string => svg.replace(/hv[0-9a-z]+/g, 'id').replace(/<title[^>]*>[^<]*<\/title>/, '');
    const all = GAME_EMBLEMS.map((game) => strip(gameEmblemSvg({ game })));
    expect(new Set(all).size).toBe(all.length);
  });

  it('sets no type in a picture: what a cover says is written by hand, the same marks on the phone and in the browser', () => {
    for (const game of GAME_EMBLEMS) expect(gameEmblemSvg({ game })).not.toMatch(/<text\b/);
  });

  it('fills its square: every cover begins with a ground of its own colour, and no two grounds are alike', () => {
    const grounds = GAME_EMBLEMS.map((game) => /<\/title>(?:<defs>.*?<\/defs>)?<path d="M0 0H120V120H0Z" fill="(#[0-9a-f]{6})"\/>/.exec(gameEmblemSvg({ game }))?.[1]);
    for (const hex of grounds) expect(hex).toBeDefined();
    expect(new Set(grounds).size).toBe(GAME_EMBLEMS.length);
  });

  it('writes only the letters it has been taught, each a clean line, and says so when asked for another', () => {
    // the letters the Kurdish alphabet adds to the Latin one are all there
    for (const ch of ['Ê', 'Î', 'Û', 'Ç', 'Ş']) expect(LETTERS).toContain(ch);
    for (const ch of LETTERS) {
      const drawn = letter(ch, 10, 20, 14, '#3a2b4d', 2);
      expect(drawn).toMatch(/^<path d="M[^"]+" fill="none" stroke="#3a2b4d" stroke-width="[\d.]+" stroke-linecap="round" stroke-linejoin="round" transform="translate\(10 20\) scale\(1\.4\)"\/>$/);
    }
    // the line is as thick as asked whatever size the letter is: thinned by as much as the letter is scaled up
    expect(letter('A', 0, 0, 20, '#000000', 3)).toContain('stroke-width="1.5"');
    expect(() => letter('ß', 0, 0, 20, '#000000', 3)).toThrow(RangeError);
  });

  it('shows each word game as the game is: Peyvok five letters wide, and words from the first lessons', () => {
    // every letter drawn on a cover is a path of the letters' own; counting them counts what is written
    const written = (game: (typeof GAME_EMBLEMS)[number]): number => gameEmblemSvg({ game }).split('stroke-linejoin="round" transform="translate(').length - 1;
    // dayik, silav and heval on the board
    expect(written('peyvok')).toBe(15);
    // dar and kar
    expect(written('rhyme')).toBe(6);
    // şêr, roj and jin: the letter two words share is written once, at the corner where they meet
    expect(written('last-letter')).toBe(7);
    // the question on the note, and the two answers the table gives: erê and na
    expect(written('who-am-i')).toBe(6);
  });

  describe('in motion', () => {
    const layersOf = (game: (typeof GAME_EMBLEMS)[number]) => gameEmblemLayers({ game, size: 120 });

    it('draws every emblem in layers, each a whole valid picture, with a pose for every moment of the loop', () => {
      for (const game of GAME_EMBLEMS) {
        const layers = layersOf(game);
        expect(layers.length, game).toBeGreaterThanOrEqual(2);
        // something in every emblem acts: a picture that only sits there has no loop to speak of
        expect(layers.some((l) => l.poses !== null), game).toBe(true);
        for (const layer of layers) {
          checkSvg(layer.svg, 120);
          expect(layer.svg).not.toMatch(/<text\b/);
          if (layer.poses) expect(layer.poses).toHaveLength(GAME_EMBLEM_SAMPLES + 1);
          for (const edge of layer.pivot) expect(edge >= 0 && edge <= 120, game).toBe(true);
        }
        expect(gameEmblemLoopMs(game), game).toBeGreaterThanOrEqual(4000);
        expect(gameEmblemLoopMs(game), game).toBeLessThanOrEqual(7000);
      }
    });

    it('ends every loop where it began, so it goes round without a jump', () => {
      for (const game of GAME_EMBLEMS) {
        for (const layer of layersOf(game)) {
          if (!layer.poses) continue;
          const [first, last] = [layer.poses[0]!, layer.poses[GAME_EMBLEM_SAMPLES]!];
          for (const field of ['x', 'y', 'sx', 'sy', 'o'] as const) expect(last[field], `${game} ${field}`).toBeCloseTo(first[field], 2);
          // a hand that has gone once round is where it started
          expect(((last.r - first.r) % 360 + 360) % 360, `${game} turn`).toBeCloseTo(0, 2);
        }
      }
    });

    it('keeps every part inside the picture, at a size and an opacity a part can have', () => {
      for (const game of GAME_EMBLEMS) {
        for (const layer of layersOf(game)) {
          for (const pose of layer.poses ?? []) {
            for (const value of Object.values(pose)) expect(Number.isFinite(value), game).toBe(true);
            expect(Math.abs(pose.x) <= 40 && Math.abs(pose.y) <= 40, game).toBe(true);
            expect(pose.sx >= 0 && pose.sx <= 1.5 && pose.sy >= 0 && pose.sy <= 1.5, game).toBe(true);
            expect(pose.o >= 0 && pose.o <= 1, game).toBe(true);
          }
        }
      }
    });

    it('is never an empty picture: at every moment something of the emblem is there to see', () => {
      for (const game of GAME_EMBLEMS) {
        const layers = layersOf(game);
        for (let at = 0; at <= GAME_EMBLEM_SAMPLES; at++) {
          const seen = layers.some((l) => l.poses === null || (l.poses[at]!.o > 0.6 && l.poses[at]!.sx > 0.6 && l.poses[at]!.sy > 0.6));
          expect(seen, `${game} at ${at}`).toBe(true);
        }
      }
    });

    it('begins and ends as the still picture: every part is where it was drawn', () => {
      for (const game of GAME_EMBLEMS) {
        for (const layer of layersOf(game)) {
          if (!layer.poses) continue;
          for (const pose of [layer.poses[0]!, layer.poses[GAME_EMBLEM_SAMPLES]!]) expect(pose, game).toEqual({ x: 0, y: 0, r: 0, sx: 1, sy: 1, o: 1 });
        }
      }
    });

    it('rests: for a good part of every loop nothing in the emblem moves at all', () => {
      for (const game of GAME_EMBLEMS.filter((g) => g !== 'race')) {
        const moving = layersOf(game).filter((l) => l.poses !== null);
        let still = 0;
        for (let at = 1; at <= GAME_EMBLEM_SAMPLES; at++) {
          const same = moving.every((l) => JSON.stringify(l.poses![at]) === JSON.stringify(l.poses![at - 1]));
          if (same) still++;
        }
        // the runners never stop; everything else has moments of rest between its beats
        expect(still / GAME_EMBLEM_SAMPLES, game).toBeGreaterThanOrEqual(0.08);
      }
    });

    it('is the same loop every time it is asked for', () => {
      for (const game of GAME_EMBLEMS) expect(JSON.stringify(layersOf(game).map((l) => l.poses))).toBe(JSON.stringify(layersOf(game).map((l) => l.poses)));
    });
  });

  it('gives every game a colour of its own for its page', () => {
    const tones = GAME_EMBLEMS.map((game) => gameEmblemTone(game));
    expect(new Set(tones).size).toBe(GAME_EMBLEMS.length);
  });

  it('prints every game’s stamp in a hue, each but Kevok in one of its own', () => {
    const hues = GAME_EMBLEMS.map((game) => gameEmblemHue(game));
    for (const hue of hues) expect(isHueName(hue)).toBe(true);
    // Kevok is only ever played alone, so it is never on an invite and may share a hue; every other game keeps its own
    expect(Object.values(PLAY_GAME_EMBLEM)).not.toContain('cloud-flight');
    const own = GAME_EMBLEMS.filter((game) => game !== 'cloud-flight').map((game) => gameEmblemHue(game));
    expect(new Set(own).size).toBe(own.length);
    expect(() => gameEmblemHue('toString' as never)).toThrow(RangeError);
  });

  it('gives every game played with friends its stamp’s hue, and a story game none', () => {
    for (const game of PLAY_GAMES) {
      const emblem = PLAY_GAME_EMBLEM[game];
      expect(playGameHue(game)).toBe(emblem ? gameEmblemHue(emblem) : null);
    }
    expect(playGameHue('stories')).toBeNull();
    expect(playGameHue('wordle-battle')).toBe('green');
    expect(playGameHue('rhyme-match')).toBe('pink');
    // every other game has a stamp of its own to take its colour from
    expect(PLAY_GAMES.filter((game) => !PLAY_GAME_EMBLEM[game])).toEqual(['stories']);
  });

  it('has a colour for every game’s card, and refuses a game it has never heard of', () => {
    for (const game of GAME_EMBLEMS) expect(gameEmblemTone(game)).toMatch(/^#[0-9a-f]{6}$/);
    expect(isGameEmblem('peyvok')).toBe(true);
    expect(isGameEmblem('constructor')).toBe(false);
    expect(() => gameEmblemSvg({ game: 'bluff' as never })).toThrow(RangeError);
    expect(() => gameEmblemTone('toString' as never)).toThrow(RangeError);
  });
});

describe('Xapînok’s pictures', () => {
  // the starter categories (api/src/games/word-categories.ts): every one of them has a picture of its own
  const STARTER = [
    'animals', 'food', 'fruit', 'vegetables', 'drinks', 'family', 'body', 'clothes', 'home', 'jobs', 'nature', 'town', 'transport', 'colours',
    'school', 'time', 'kitchen', 'feelings', 'play', 'music', 'celebrations', 'tools', 'village', 'numbers', 'weather', 'health', 'people',
    'taste', 'stories', 'money', 'qualities', 'character', 'actions', 'culture', 'language', 'work', 'travel', 'things', 'sports', 'world',
    'kurdistan', 'legends',
  ];

  it('draws a valid, self-contained picture for every category, way to play and emblem, small and large', () => {
    for (const size of [40, 56, 120]) {
      for (const category of [null, ...IMPOSTOR_CATEGORY_PICTURES, 'a-category-an-editor-made']) checkSvg(impostorCategorySvg({ category, size }), size);
      for (const way of IMPOSTOR_WAYS_DRAWN) checkSvg(impostorWaySvg({ way, size }), size);
      for (const emblem of IMPOSTOR_EMBLEMS_DRAWN) checkSvg(impostorEmblemSvg({ emblem, size }), size);
    }
  });

  it('has a picture of its own for each starter category, and no two alike', () => {
    expect([...IMPOSTOR_CATEGORY_PICTURES].sort()).toEqual([...STARTER].sort());
    const strip = (svg: string): string => svg.replace(/hv[0-9a-z]+/g, 'id').replace(/<title[^>]*>[^<]*<\/title>/, '');
    const all = [null, ...IMPOSTOR_CATEGORY_PICTURES].map((category) => strip(impostorCategorySvg({ category })));
    expect(new Set(all).size).toBe(all.length);
    const ways = IMPOSTOR_WAYS_DRAWN.map((way) => strip(impostorWaySvg({ way })));
    expect(new Set(ways).size).toBe(3);
  });

  it('gives a category nobody has drawn the label every category can wear, and any category the fan of cards', () => {
    const strip = (svg: string): string => svg.replace(/ (id|aria-labelledby)="[^"]*"/g, '').replace(/url\(#[^)]*\)/g, 'url()');
    const label = impostorCategorySvg({ category: 'made-later' });
    expect(strip(impostorCategorySvg({ category: 'another-one' }))).toBe(strip(label));
    expect(strip(label)).not.toBe(strip(impostorCategorySvg({ category: 'animals' })));
    expect(strip(impostorCategorySvg({ category: null }))).not.toBe(strip(label));
    // a slug that is a word of the language's own is no picture: only the listed ones are
    expect(strip(impostorCategorySvg({ category: 'constructor' }))).toBe(strip(label));
    expect(impostorCategoryTone('constructor')).toBe(impostorCategoryTone('made-later'));
  });

  it('is the same picture every time, labels itself, and never writes a word or a numeral', () => {
    for (const category of [null, ...IMPOSTOR_CATEGORY_PICTURES]) {
      const svg = impostorCategorySvg({ category });
      expect(impostorCategorySvg({ category })).toBe(svg);
      expect(svg).toMatch(/<title id="[^"]+">[^<]+<\/title>/);
      expect(svg).not.toMatch(/<text/);
    }
    expect(impostorCategorySvg({ category: 'fruit', title: 'fêkî & <sêv>' })).toContain('fêkî &amp; &lt;sêv&gt;');
    // the numbers are counted, one bead, two, three: each bead is three ellipses
    expect((impostorCategorySvg({ category: 'numbers' }).match(/<ellipse/g) ?? []).length).toBe(6 * 3);
  });

  it('keeps ids apart between the pictures on one page, and uses a caller’s prefix', () => {
    const seen = new Set<string>();
    const all = [
      ...[null, ...IMPOSTOR_CATEGORY_PICTURES].map((category) => impostorCategorySvg({ category })),
      ...IMPOSTOR_WAYS_DRAWN.map((way) => impostorWaySvg({ way })),
      ...IMPOSTOR_EMBLEMS_DRAWN.map((emblem) => impostorEmblemSvg({ emblem })),
    ];
    for (const svg of all) {
      for (const [, id] of svg.matchAll(/ id="([^"]+)"/g)) {
        expect(seen.has(id!), id).toBe(false);
        seen.add(id!);
      }
    }
    expect(impostorWaySvg({ way: 'odd', idPrefix: 'mine' })).toContain('id="minet"');
  });

  it('centres every head on a fanned card’s face, clear of its rim and edges', () => {
    // A card is a turned group: its outline first (M x+r y H x+w-r A r … V y+h-r …) and its head last.
    const card = /<g transform="rotate\([^)]+\)"><path d="M([\d.]+) ([\d.]+)H([\d.]+)A([\d.]+) [^V]+V([\d.]+).*?<path d="(M60,[^"]+)"[^>]*transform="translate\(([\d.]+) ([\d.]+)\) scale\(([\d.]+)\) translate\(-60 -58\)"\/><\/g>/g;
    /** An outline's knots, where each of its curves starts and ends, which is its edge near enough. */
    const knots = (d: string): (readonly [number, number])[] => {
      const at: (readonly [number, number])[] = [];
      let [x, y] = [0, 0];
      for (const [, cmd, args] of d.matchAll(/([Mlcsz])([^Mlcsz]*)/g)) {
        const v = (args!.match(/-?[\d.]+/g) ?? []).map(Number);
        const step = cmd === 'c' ? 6 : cmd === 's' ? 4 : 2;
        for (let i = 0; i + step <= v.length; i += step) {
          [x, y] = cmd === 'M' ? [v[i]!, v[i + 1]!] : [x + v[i + step - 2]!, y + v[i + step - 1]!];
          at.push([x, y]);
        }
      }
      return at;
    };
    // The written numbers round to tenths and hundredths, which can cost the clear space a fraction of a unit.
    const clear = FACE_CLEAR - 0.25;
    const pictures = [impostorWaySvg({ way: 'classic' }), impostorEmblemSvg({ emblem: 'cards' }), gameEmblemSvg({ game: 'impostor' })];
    const heads = pictures.flatMap((svg) => [...svg.matchAll(card)]);
    expect(heads).toHaveLength(3 + 5 + 3);
    for (const m of heads) {
      const [mx, top, hx, r, vy] = m.slice(1, 6).map(Number) as [number, number, number, number, number];
      const [cx, cy, k] = m.slice(7, 10).map(Number) as [number, number, number];
      const outline = knots(m[6]!).map(([x, y]) => [cx + k * (x - 60), cy + k * (y - 58)] as const);
      const xs = outline.map(([x]) => x);
      const ys = outline.map(([, y]) => y);
      const face = { left: mx - r + CARD_RIM, top: top + CARD_RIM, right: hx + r, bottom: vy + r };
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(face.left + clear);
      expect(Math.max(...xs)).toBeLessThanOrEqual(face.right - clear);
      expect(Math.min(...ys)).toBeGreaterThanOrEqual(face.top + clear);
      expect(Math.max(...ys)).toBeLessThanOrEqual(face.bottom - clear);
      expect(Math.abs((Math.min(...xs) + Math.max(...xs)) / 2 - (face.left + face.right) / 2)).toBeLessThan(0.3);
      expect(Math.abs((Math.min(...ys) + Math.max(...ys)) / 2 - (face.top + face.bottom) / 2)).toBeLessThan(0.3);
    }
  });

  it('has a colour for every tile, and stays light enough to put a page of them on one screen', () => {
    for (const category of [null, ...IMPOSTOR_CATEGORY_PICTURES, 'made-later']) expect(impostorCategoryTone(category)).toMatch(/^#[0-9a-f]{6}$/);
    for (const way of IMPOSTOR_WAYS_DRAWN) expect(impostorWayTone(way)).toMatch(/^#[0-9a-f]{6}$/);
    const heaviest = Math.max(...[null, ...IMPOSTOR_CATEGORY_PICTURES].map((category) => impostorCategorySvg({ category }).length));
    expect(heaviest).toBeLessThan(6 * 1024);
  });

  it('lists categories with the easily named ones first, and one nobody has drawn after them all', () => {
    const listed = impostorCategoriesInOrder([{ slug: 'world' }, { slug: 'made-later' }, { slug: 'fruit' }, { slug: 'another-one' }, { slug: 'animals' }]);
    expect(listed.map((c) => c.slug)).toEqual(['animals', 'fruit', 'world', 'made-later', 'another-one']);
    expect(impostorCategoryRank('animals')).toBe(0);
    expect(impostorCategoryRank('made-later')).toBe(IMPOSTOR_CATEGORY_PICTURES.length);
  });

  it('refuses a way, an emblem or a size it cannot draw', () => {
    expect(() => impostorWaySvg({ way: 'loud' as never })).toThrow(RangeError);
    expect(() => impostorEmblemSvg({ emblem: 'crown' as never })).toThrow(RangeError);
    expect(() => impostorCategorySvg({ category: 'fruit', size: 0 })).toThrow(RangeError);
  });
});

/**
 * The email pictures (email.ts): a small looping scene per email kind. They are written out as images for the emails,
 * so every moment of every loop must stand alone as a drawing.
 */
describe('the emails’ pictures', () => {
  const MOMENTS = [0, 0.1, 0.25, 0.37, 0.5, 0.62, 0.75, 0.9, 0.99];
  const strip = (svg: string): string => svg.replace(/hv[0-9a-z]+/g, 'id').replace(/<title[^>]*>[^<]*<\/title>/, '');

  it('draws a valid, self-contained picture at every moment of every loop, small and large', () => {
    for (const picture of EMAIL_PICTURES) {
      for (const at of MOMENTS) checkSvg(emailPictureSvg({ picture, size: 120, at }), 120);
      for (const size of [56, 248]) checkSvg(emailPictureSvg({ picture, size }), size);
    }
  });

  it('is the same picture every time, no two alike, labelled, and without a word or a numeral', () => {
    const all = EMAIL_PICTURES.map((picture) => {
      const svg = emailPictureSvg({ picture });
      expect(emailPictureSvg({ picture })).toBe(svg);
      expect(svg).toMatch(/<title id="[^"]+">[^<]+<\/title>/);
      for (const at of MOMENTS) expect(emailPictureSvg({ picture, at }), `${picture} at ${at}`).not.toMatch(/<text/);
      return strip(svg);
    });
    expect(new Set(all).size).toBe(all.length);
    expect(emailPictureSvg({ picture: 'key', title: 'kilît & <mifte>' })).toContain('kilît &amp; &lt;mifte&gt;');
  });

  it('moves, comes back to where it began, and rests on a moment of its own loop', () => {
    for (const picture of EMAIL_PICTURES) {
      const moments = new Set(MOMENTS.map((at) => strip(emailPictureSvg({ picture, at }))));
      // a loop is more than a still: most of its moments differ from each other
      expect(moments.size, picture).toBeGreaterThanOrEqual(6);
      // the end of a turn is the start of the next, wherever the count has got to
      expect(emailPictureSvg({ picture, at: 1 })).toBe(emailPictureSvg({ picture, at: 0 }));
      expect(emailPictureSvg({ picture, at: 2.25 })).toBe(emailPictureSvg({ picture, at: 0.25 }));
      expect(emailPictureSvg({ picture, at: -0.75 })).toBe(emailPictureSvg({ picture, at: 0.25 }));
      const still = emailPictureStill(picture);
      expect(still, picture).toBeGreaterThanOrEqual(0);
      expect(still, picture).toBeLessThan(1);
      expect(emailPictureSvg({ picture })).toBe(emailPictureSvg({ picture, at: still }));
      // slow enough to be calm, short enough that a glance sees the whole of it
      expect(emailPictureLoopMs(picture), picture).toBeGreaterThanOrEqual(2000);
      expect(emailPictureLoopMs(picture), picture).toBeLessThanOrEqual(4500);
    }
  });

  it('closes its loop on the bell hanging still, so its ringing starts and ends at rest', () => {
    // the bell and its clapper are each turned about their own point: no turn at all at the seam
    for (const at of [0, 0.999]) {
      const turns = [...emailPictureSvg({ picture: 'bell', at }).matchAll(/rotate\((-?[0-9.]+) /g)].map((m) => Math.abs(Number(m[1])));
      expect(turns.length, `at ${at}`).toBe(2);
      for (const turn of turns) expect(turn, `at ${at}`).toBeLessThan(0.5);
    }
    // and in between it swings
    expect(emailPictureSvg({ picture: 'bell', at: 1 / 12 })).toMatch(/rotate\(1[0-9](\.[0-9]+)? /);
  });

  it('stands each picture on a pale tile of its own colour', () => {
    for (const picture of EMAIL_PICTURES) {
      const tone = emailPictureTone(picture);
      expect(tone, picture).toMatch(/^#[0-9a-f]{6}$/);
      // pale enough that the picture reads on it: every channel in the upper part of its range
      for (const channel of [1, 3, 5]) expect(parseInt(tone.slice(channel, channel + 2), 16), picture).toBeGreaterThanOrEqual(0xc8);
    }
  });

  it('refuses a picture nobody has drawn, a size that is not one, and a moment that is not a number', () => {
    expect(() => emailPictureSvg({ picture: 'dragon' as EmailPicture })).toThrow(RangeError);
    expect(() => emailPictureTone('constructor' as EmailPicture)).toThrow(RangeError);
    expect(() => emailPictureLoopMs('toString' as EmailPicture)).toThrow(RangeError);
    expect(() => emailPictureSvg({ picture: 'key', size: 0 })).toThrow(RangeError);
    expect(() => emailPictureSvg({ picture: 'key', at: Number.NaN })).toThrow(RangeError);
  });
});

describe('the chest', () => {
  const CHESTS: readonly ChestTier[] = ['common', 'rare', 'epic'];

  it('draws every tier shut and open, large and small, as a valid picture, and the same picture each time', () => {
    for (const tier of CHESTS) {
      for (const size of [28, 46, 96, 220]) {
        checkSvg(chestSvg({ tier, size }), size);
        checkSvg(chestSvg({ tier, size, open: true }), size);
      }
      checkSvg(chestSvg({ tier, allLayers: true }), 96);
      expect(chestSvg({ tier })).toBe(chestSvg({ tier }));
      expect(chestSvg({ tier, open: true })).not.toBe(chestSvg({ tier }));
    }
    expect(new Set(CHESTS.map((tier) => chestSvg({ tier }))).size).toBe(3);
  });

  it('is drawn as the layers the apps move, back to front, each standing alone in its own box', () => {
    expect(CHEST_LAYERS).toEqual(['shadow', 'bloom', 'lidOpen', 'rays', 'body', 'light', 'lock', 'glint', 'lid', 'seam', 'sparkle']);
    const drawing = chestDrawing('rare');
    expect(Object.keys(drawing.layers)).toEqual([...CHEST_LAYERS]);
    const holder = new Map<string, ChestLayerId>();
    for (const id of CHEST_LAYERS) {
      const layer = drawing.layers[id];
      expect(layer.id).toBe(id);
      expect(layer.box.w).toBeGreaterThan(0);
      expect(layer.box.h).toBeGreaterThan(0);
      // a layer carries its own defs: every reference in it points inside it, and no id is another layer's
      const refs: string[] = [];
      const ids = new Set<string>();
      walk(parse(chestLayerSvg(layer)), (e) => {
        if (e.attrs.id) ids.add(e.attrs.id);
        for (const v of Object.values(e.attrs)) for (const m of v.matchAll(/url\(#([^)]*)\)/g)) refs.push(m[1] ?? '');
      });
      for (const r of refs) expect(ids.has(r), `${id} refers to ${r}`).toBe(true);
      for (const i of ids) {
        expect(holder.get(i), `id ${i} in ${id} and ${holder.get(i)}`).toBeUndefined();
        holder.set(i, id);
      }
    }
    // the whole picture names each part, so a page can move the groups
    const parts = (svg: string): string[] => [...svg.matchAll(/data-part="([^"]+)"/g)].map((m) => m[1] ?? '');
    expect(parts(chestSvg({ tier: 'rare', allLayers: true }))).toEqual([...CHEST_LAYERS]);
    expect(parts(chestSvg({ tier: 'rare' }))).toEqual(['shadow', 'body', 'lock', 'lid']);
    expect(parts(chestSvg({ tier: 'rare', open: true }))).toEqual(['shadow', 'lidOpen', 'rays', 'body', 'light', 'lock']);
    // the hinge is on the lid and the mouth in the light, both inside the shut chest's box; the rays turn about the mouth
    const within = (pt: readonly [number, number], box: { x: number; y: number; w: number; h: number }): boolean =>
      pt[0] >= box.x && pt[0] <= box.x + box.w && pt[1] >= box.y && pt[1] <= box.y + box.h;
    expect(within(drawing.hinge, drawing.layers.lid.box)).toBe(true);
    expect(within(drawing.mouth, drawing.layers.light.box)).toBe(true);
    expect(within(drawing.hinge, CHEST_BOX)).toBe(true);
    // the shafts and the bloom grow about the mouth, so their boxes are centred on it
    for (const part of ['rays', 'bloom'] as const) {
      const box = drawing.layers[part].box;
      expect([box.x + box.w / 2, box.y + box.h / 2], part).toEqual(drawing.mouth);
    }
    expect(drawing.box).toEqual(CHEST_BOX);
  });

  it('draws each twinkling star and rising mote on its own, centred in its box so it flares about its middle', () => {
    // a layer carries its own defs: every reference in it points inside it
    const refsResolve = (svg: string): boolean => {
      const ids = new Set([...svg.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
      return [...svg.matchAll(/url\(#([^)]*)\)/g)].every((m) => ids.has(m[1]));
    };
    expect(CHEST_TWINKLES.length).toBeGreaterThanOrEqual(5);
    expect(CHEST_MOTES.length).toBeGreaterThanOrEqual(4);
    const holder = new Set<string>();
    CHEST_TWINKLES.forEach((t, i) => {
      const layer = chestTwinkle(i);
      expect(layer.id).toBe('twinkle');
      expect([layer.box.x + layer.box.w / 2, layer.box.y + layer.box.h / 2]).toEqual([...t.at]);
      expect(t.delay).toBeGreaterThanOrEqual(0);
      expect(t.delay).toBeLessThan(1);
      expect(refsResolve(chestLayerSvg(layer))).toBe(true);
      for (const [, id] of chestLayerSvg(layer).matchAll(/id="([^"]+)"/g)) {
        expect(holder.has(id ?? ''), `${id}`).toBe(false);
        holder.add(id ?? '');
      }
    });
    CHEST_MOTES.forEach((m, i) => {
      const layer = chestMote(i);
      expect(layer.id).toBe('mote');
      expect([layer.box.x + layer.box.w / 2, layer.box.y + layer.box.h / 2]).toEqual([m.x, m.y]);
      // a mote starts over the mouth and rises into the shafts
      expect(m.y).toBeLessThan(chestDrawing('rare').mouth[1]);
      expect(m.rise).toBeGreaterThan(0);
      expect(refsResolve(chestLayerSvg(layer))).toBe(true);
    });
    // two chests on one page keep their glints and motes apart
    for (const make of [chestTwinkle, chestMote]) {
      const ids = (prefix: string): string[] => [...chestLayerSvg(make(0, { idPrefix: prefix })).matchAll(/id="([^"]+)"/g)].map((m) => m[1] ?? '');
      const a = ids('a');
      for (const id of ids('b')) expect(a).not.toContain(id);
    }
    expect(() => chestTwinkle(CHEST_TWINKLES.length)).toThrow(RangeError);
    expect(() => chestMote(-1)).toThrow(RangeError);
  });

  it('paints each tier its own wood and metal: walnut in pewter, sky-blue planks in copper, pomegranate lacquer in gold with a garnet', () => {
    // each tier its own wood and its own metal, so they tell apart at a glance
    expect(new Set(CHESTS.map((tier) => CHEST_TINTS[tier].wood)).size).toBe(3);
    expect(new Set(CHESTS.map((tier) => CHEST_TINTS[tier].metal)).size).toBe(3);
    // the rare chest follows the owner’s painted reference: sky-blue planks in warm copper
    expect(CHEST_TINTS.rare.wood.face).toBe('#3aa2dc');
    expect(CHEST_TINTS.rare.metal.face).toBe('#dd9150');
    expect(CHEST_TINTS.common.strap).toBeNull();
    expect(CHEST_TINTS.rare.strap).toBeNull();
    expect(CHEST_TINTS.epic.strap).not.toBeNull();
    expect(CHEST_TINTS.epic.wood.face).toBe('#a8233a');
    expect(CHEST_TINTS.epic.gem).toBe(true);
    expect(CHEST_TINTS.rare.gem).toBe(false);
    // only the rare chest wears blue, and nothing is violet or green
    for (const tier of CHESTS) {
      for (const [hex] of chestSvg({ tier, allLayers: true }).matchAll(/#[0-9a-f]{6}/g)) {
        const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
        const warm = r >= b && r >= g;
        const sky = tier === 'rare' && b >= g && g >= r;
        expect(warm || sky, `${tier} wears ${hex}`).toBe(true);
      }
    }
    expect(chestSvg({ tier: 'epic' })).toContain('#c8243f');
    expect(chestSvg({ tier: 'rare' })).not.toContain('#c8243f');
  });

  it('draws less as it gets smaller, draws the glint at each phase, and refuses what it cannot draw', () => {
    for (const tier of CHESTS) {
      expect(elements(chestSvg({ tier, size: 24 })), tier).toBeLessThan(elements(chestSvg({ tier, size: 46 })));
      expect(elements(chestSvg({ tier, size: 46 })), tier).toBeLessThan(elements(chestSvg({ tier, size: 96 })));
    }
    const phases = [0, 0.25, 0.5, 1].map((phase) => chestLayerSvg(chestGlint(phase)));
    expect(new Set(phases).size).toBe(4);
    expect(chestLayerSvg(chestGlint(0.25))).toBe(phases[1]);
    for (const svg of phases) parse(svg);
    expect(() => chestGlint(1.5)).toThrow(RangeError);
    expect(() => chestSvg({ tier: 'legendary' as ChestTier })).toThrow(RangeError);
    expect(() => chestSvg({ tier: 'rare', size: 0 })).toThrow(RangeError);
    expect(() => chestSvg({ tier: 'rare', idPrefix: 'a b' })).toThrow(RangeError);
  });

  it('lets the light come out of the box: the column stands on the mouth and rises, and the spill over the rim lies flat', () => {
    const drawing = chestDrawing('epic');
    const [mx, my] = drawing.mouth;
    // what the column draws, leaving out the outlines it is clipped by
    const drawn = drawing.layers.rays.markup.replace(/<clipPath[\s\S]*?<\/clipPath>/g, '');
    const points = [...drawn.matchAll(/d="([^"]+)"/g)].flatMap((m) => [...(m[1] ?? '').matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((p) => [Number(p[1]), Number(p[2])] as const));
    expect(points.length).toBeGreaterThan(20);
    // nothing of the column is below the rim, and where it starts it lies within the box, over its mouth
    for (const [, y] of points) expect(y).toBeLessThanOrEqual(my + 3);
    const feet = points.filter(([, y]) => y > my - 1);
    expect(feet.length).toBeGreaterThan(4);
    const { body } = drawing.layers;
    for (const [x] of feet) expect(x > body.box.x + 4 && x < body.box.x + body.box.w - 4, `foot at ${x}`).toBe(true);
    // it rises well above the open lid, as a column, never out to the sides
    expect(Math.min(...points.map(([, y]) => y))).toBeLessThan(drawing.layers.lidOpen.box.y);
    for (const [x] of points) expect(Math.abs(x - mx)).toBeLessThan(60);
    // its haze is kept off the open lid, which stands solid behind it, and what stands over an open chest clears the lid
    expect(drawing.layers.rays.markup).toMatch(/<clipPath[^>]*><path d="[^"]+" clip-rule="evenodd"\/><\/clipPath>/);
    expect(CHEST_OPEN_TOP).toBeLessThan(CHEST_BOX.y);
    expect(CHEST_OPEN_TOP).toBeLessThanOrEqual(drawing.layers.lidOpen.box.y + 1.5);
    // the light over the rim is a flat glow lying across the mouth, not a halo round the chest
    const bloom = /<ellipse[^>]*rx="([\d.]+)" ry="([\d.]+)"/.exec(drawing.layers.bloom.markup);
    expect(Number(bloom?.[2])).toBeLessThan(Number(bloom?.[1]) / 3);
    // a shut chest shows no light but its seam, and the light inside is drawn over the box, in its mouth
    expect(chestSvg({ tier: 'epic' })).not.toMatch(/data-part="(rays|bloom|light)"/);
    const { light } = drawing.layers;
    expect(light.box.y).toBeLessThan(my);
    expect(light.box.y + light.box.h).toBeLessThanOrEqual(body.box.y + body.box.h);
  });

  it('is seen as a solid from one side: the shut lid’s shading follows one light, and the tiers differ in their metal and wood', () => {
    // each tier’s chest is its own picture at every size, and a larger drawing has the finer shading a small one leaves out
    for (const tier of CHESTS) expect(chestSvg({ tier, size: 96 }).match(/<linearGradient/g)?.length ?? 0).toBeGreaterThan(chestSvg({ tier, size: 46 }).match(/<linearGradient/g)?.length ?? 0);
    // iron is matte and gold polished, and only the lacquered chest shines
    expect(CHEST_TINTS.common.metal.gloss).toBeLessThan(CHEST_TINTS.rare.metal.gloss);
    expect(CHEST_TINTS.rare.metal.gloss).toBeLessThan(CHEST_TINTS.epic.metal.gloss);
    expect(CHESTS.filter((tier) => CHEST_TINTS[tier].lacquer)).toEqual(['epic']);
    // a waiting chest glows at its seam more the finer it is
    expect(CHEST_TINTS.common.seam).toBeLessThan(CHEST_TINTS.rare.seam);
    expect(CHEST_TINTS.rare.seam).toBeLessThanOrEqual(CHEST_TINTS.epic.seam);
  });

  it('labels itself, and escapes a caller’s label', () => {
    expect(chestSvg({ tier: 'epic' })).toMatch(/>Chest<\/title>/);
    const svg = chestSvg({ tier: 'epic', title: 'Epic <chest> & "more"' });
    checkSvg(svg, 96);
    expect(svg).toContain('Epic &lt;chest&gt; &amp; &quot;more&quot;');
  });
});

describe('the chest’s hop', () => {
  const shares = (curve: ChestHopCurve): number[] => curve.map(([at]) => at);
  const ordered = (ats: number[]): boolean => ats.every((at, i) => i === 0 || at > (ats[i - 1] as number));

  it('runs a second from rest to rest, every frame later than the last', () => {
    expect(CHEST_HOP_MS).toBe(1000);
    expect(ordered(CHEST_HOP.map((f) => f.at))).toBe(true);
    expect(CHEST_HOP[0]).toEqual({ at: 0, rise: 0, wide: 1, tall: 1, tilt: 0 });
    expect(CHEST_HOP[CHEST_HOP.length - 1]).toEqual({ at: 1, rise: 0, wide: 1, tall: 1, tilt: 0 });
    for (const curve of [CHEST_HOP_LID, CHEST_HOP_LIGHT, CHEST_HOP_SHADOW, CHEST_HOP_SPARKLE, CHEST_HOP_RAYS, CHEST_HOP_RAYS_REACH, CHEST_HOP_BLOOM, CHEST_HOP_BLOOM_SIZE]) {
      expect(ordered(shares(curve))).toBe(true);
      expect(curve[0]?.[0]).toBe(0);
      expect(curve[curve.length - 1]?.[0]).toBe(1);
    }
  });

  it('crouches before it springs, is highest before it lands, and never leaves the ground again', () => {
    const top = CHEST_HOP.reduce((best, f) => (f.rise > best.rise ? f : best));
    const crouch = CHEST_HOP.find((f) => f.tall < 1) as (typeof CHEST_HOP)[number];
    expect(crouch.at).toBeLessThan(top.at);
    expect(crouch.wide).toBeGreaterThan(1);
    expect(top.at).toBeLessThan(CHEST_HOP_LAND);
    expect(top.tall).toBeGreaterThan(1);
    const landing = CHEST_HOP.find((f) => f.at === CHEST_HOP_LAND) as (typeof CHEST_HOP)[number];
    expect(landing.rise).toBe(0);
    expect(landing.wide).toBeGreaterThan(1);
    expect(landing.tall).toBeLessThan(1);
    expect(CHEST_HOP.filter((f) => f.at > CHEST_HOP_LAND).every((f) => f.rise === 0)).toBe(true);
    // a squash keeps roughly the chest's area, so it reads as the same chest pressed, not a smaller one
    for (const f of CHEST_HOP) expect(f.wide * f.tall).toBeGreaterThan(0.9);
    for (const f of CHEST_HOP) expect(f.wide * f.tall).toBeLessThan(1.1);
    // the shiver is in the crouch, and the chest flies straight
    expect(CHEST_HOP.filter((f) => f.tilt !== 0).every((f) => f.at < top.at && f.tall < 1)).toBe(true);
  });

  it('keeps the lid shut through the crouch, opens it on the way up, and rocks it back as it lands', () => {
    const top = CHEST_HOP.reduce((best, f) => (f.rise > best.rise ? f : best));
    const crouchEnd = CHEST_HOP.filter((f) => f.rise === 0 && f.at < top.at).pop() as (typeof CHEST_HOP)[number];
    expect(chestHopAt(CHEST_HOP_LID, crouchEnd.at)).toBe(0);
    expect(chestHopAt(CHEST_HOP_LID, top.at)).toBeGreaterThan(0.5);
    expect(chestHopAt(CHEST_HOP_LID, CHEST_HOP_LAND)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...CHEST_HOP_LID.map(([, v]) => v))).toBeGreaterThan(1);
    expect(chestHopAt(CHEST_HOP_LID, 1)).toBe(1);
    // the light comes with the lid, the stars with the landing
    expect(chestHopAt(CHEST_HOP_LIGHT, crouchEnd.at)).toBe(0);
    expect(chestHopAt(CHEST_HOP_LIGHT, 1)).toBe(1);
    expect(chestHopAt(CHEST_HOP_SPARKLE, top.at)).toBe(0);
    expect(chestHopAt(CHEST_HOP_SPARKLE, CHEST_HOP_LAND)).toBeGreaterThan(0);
    expect(chestHopAt(CHEST_HOP_SPARKLE, 1)).toBe(1);
    // the shadow is smallest under the chest in the air and pressed wide as it lands
    expect(chestHopAt(CHEST_HOP_SHADOW, top.at)).toBeLessThan(1);
    expect(chestHopAt(CHEST_HOP_SHADOW, CHEST_HOP_LAND)).toBeGreaterThan(1);
    expect(chestHopAt(CHEST_HOP_SHADOW, 0)).toBe(1);
    expect(chestHopAt(CHEST_HOP_SHADOW, 1)).toBe(1);
  });

  it('lifts the lid ajar with light out of the gap before throwing it open, then flashes the bloom as the shafts shoot up', () => {
    const top = CHEST_HOP.reduce((best, f) => (f.rise > best.rise ? f : best));
    // ajar while the chest springs: lifted a little, held, then thrown open by the top of the hop
    const ajar = CHEST_HOP_LID.filter(([, v]) => v > 0 && v < 0.5);
    expect(ajar.length).toBeGreaterThanOrEqual(2);
    expect(ajar.every(([at]) => at < top.at)).toBe(true);
    expect(CHEST_LID_AJAR.at).toBeLessThan(CHEST_LID_AWAY.at);
    expect(CHEST_LID_AJAR.deg).toBeLessThan(CHEST_LID_AWAY.deg);
    // while it is ajar the gap is lit, the shafts leak out short and the bloom glows, all before the lid is open
    const [ajarAt] = ajar[0] as readonly [number, number];
    for (const curve of [CHEST_HOP_LIGHT, CHEST_HOP_RAYS, CHEST_HOP_BLOOM, CHEST_HOP_SEAM]) expect(chestHopAt(curve, ajarAt)).toBeGreaterThan(0.3);
    expect(chestHopAt(CHEST_HOP_RAYS_REACH, ajarAt)).toBeLessThan(0.6);
    // then the shafts overshoot their reach and the bloom its size as the lid opens, and both settle at full
    expect(Math.max(...CHEST_HOP_RAYS_REACH.map(([, v]) => v))).toBeGreaterThan(1);
    expect(Math.max(...CHEST_HOP_BLOOM_SIZE.map(([, v]) => v))).toBeGreaterThan(1);
    expect(chestHopAt(CHEST_HOP_RAYS_REACH, 1)).toBe(1);
    expect(chestHopAt(CHEST_HOP_BLOOM_SIZE, 1)).toBe(1);
    expect(chestHopAt(CHEST_HOP_RAYS, 1)).toBe(1);
    expect(chestHopAt(CHEST_HOP_BLOOM, 1)).toBeGreaterThan(0.5);
    expect(chestHopAt(CHEST_HOP_BLOOM, 1)).toBeLessThan(1);
    expect(CHEST_TWINKLE_MS).toBeGreaterThan(CHEST_HOP_MS);
    expect(CHEST_MOTE_MS).toBeGreaterThan(CHEST_HOP_MS);
  });

  it('reads a curve by straight lines, flat beyond its ends', () => {
    const curve: ChestHopCurve = [
      [0, 0],
      [0.5, 1],
      [1, 0.5],
    ];
    expect(chestHopAt(curve, -1)).toBe(0);
    expect(chestHopAt(curve, 0.25)).toBeCloseTo(0.5);
    expect(chestHopAt(curve, 0.5)).toBe(1);
    expect(chestHopAt(curve, 0.75)).toBeCloseTo(0.75);
    expect(chestHopAt(curve, 2)).toBe(0.5);
    expect(() => chestHopAt([], 0.5)).toThrow(RangeError);
  });

  it('lights the seam through the crouch and puts it out once the lid is off', () => {
    expect(CHEST_HOP_SEAM[0]?.[0]).toBe(0);
    expect(CHEST_HOP_SEAM[CHEST_HOP_SEAM.length - 1]?.[0]).toBe(1);
    const lidOff = CHEST_HOP_LID.find(([, v]) => v >= 1)?.[0] ?? 1;
    expect(chestHopAt(CHEST_HOP_SEAM, 0.2)).toBeGreaterThan(chestHopAt(CHEST_HOP_SEAM, 0));
    expect(chestHopAt(CHEST_HOP_SEAM, lidOff)).toBe(0);
  });
});

describe('the chest’s lid', () => {
  /** Where a point of the picture goes under a pose about the hinge, as CSS and the phone apply `translate rotate skewX scale`. */
  function posed([x, y]: readonly [number, number], pose: ChestPose, hinge: readonly [number, number]): [number, number] {
    const [sx, sy] = [(x - hinge[0]) * pose.scaleX, (y - hinge[1]) * pose.scaleY];
    const kx = sx + Math.tan((pose.skew * Math.PI) / 180) * sy;
    const r = (pose.rotate * Math.PI) / 180;
    return [hinge[0] + pose.x + kx * Math.cos(r) - sy * Math.sin(r), hinge[1] + pose.y + kx * Math.sin(r) + sy * Math.cos(r)];
  }

  it('lifts on its hinge without sinking any part of it into the box', () => {
    const drawing = chestDrawing('rare');
    // the flat faces of the shut lid: its boards, bands and lip
    const corners = [...drawing.layers.lid.markup.matchAll(/d="(M[\d. -]+(?:L[\d. -]+)+Z)"/g)].flatMap((m) => [...(m[1] ?? '').matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((p) => [Number(p[1]), Number(p[2])] as const));
    expect(corners.length).toBeGreaterThan(40);
    expect(chestLidPose(0)).toEqual({ x: 0, y: 0, rotate: 0, skew: 0, scaleX: 1, scaleY: 1 });
    for (const deg of [CHEST_KNOCK_LIFT.deg, CHEST_LID_AJAR.deg, CHEST_LID_AWAY.deg]) {
      const pose = chestLidPose(deg);
      // the lid goes up as it opens, and looks shorter as its front turns away from us
      expect(pose.y).toBeLessThan(0);
      expect(pose.scaleY).toBeLessThan(1);
      for (const c of corners) expect(posed(c, pose, drawing.hinge)[1], `${deg}° at ${c.join(' ')}`).toBeLessThan(c[1] + 0.5);
    }
    // a bigger lift goes further
    expect(chestLidPose(CHEST_LID_AWAY.deg).y).toBeLessThan(chestLidPose(CHEST_LID_AJAR.deg).y);
    expect(() => chestLidPose(Number.NaN)).toThrow(RangeError);
  });

  it('knocks and swings away through the same poses, and the open lid stands up off the hinge and rocks back', () => {
    expect(chestKnockPose(0)).toEqual(chestLidPose(0));
    expect(chestKnockPose(1).y).toBeCloseTo(chestLidPose(CHEST_KNOCK_LIFT.deg).y - CHEST_KNOCK_LIFT.rise, 2);
    expect(chestLidAway(0)).toEqual({ pose: chestLidPose(0), opacity: 1 });
    expect(chestLidAway(CHEST_LID_AJAR.at).pose.rotate).toBeCloseTo(chestLidPose(CHEST_LID_AJAR.deg).rotate, 2);
    expect(chestLidAway(CHEST_LID_AJAR.at).opacity).toBe(1);
    expect(chestLidAway(CHEST_LID_AWAY.at).opacity).toBe(0);
    // the open lid comes in squashed flat on its hinge, stands whole at 1, and past it leans back a little shorter
    expect(chestLidRise(CHEST_LID_RISE.from)).toEqual({ opacity: 0, tall: CHEST_LID_RISE.squash, lean: 0 });
    expect(chestLidRise(CHEST_LID_RISE.full).opacity).toBe(1);
    expect(chestLidRise(1)).toEqual({ opacity: 1, tall: 1, lean: 0 });
    const past = chestLidRise(Math.max(...CHEST_HOP_LID.map(([, v]) => v)));
    expect(past.lean).toBeGreaterThan(0);
    expect(past.tall).toBeLessThan(1);
  });
});

describe('the chest’s knock', () => {
  it('loops seamlessly, frame after frame, from rest back to the same rest', () => {
    expect(CHEST_KNOCK_MS).toBeGreaterThan(2000);
    const ats = CHEST_KNOCK.map((f) => f.at);
    expect(ats[0]).toBe(0);
    expect(ats[ats.length - 1]).toBe(1);
    expect(ats.every((at, i) => i === 0 || at > (ats[i - 1] as number))).toBe(true);
    const [first, last] = [CHEST_KNOCK[0]!, CHEST_KNOCK[CHEST_KNOCK.length - 1]!];
    expect({ ...first, at: 1 }).toEqual(last);
    expect(first.lid).toBe(0);
  });

  it('jumps the lid twice, the second smaller, lands it shut, and rests most of the loop', () => {
    for (const f of CHEST_KNOCK) {
      expect(f.lid).toBeGreaterThanOrEqual(0);
      expect(f.lid).toBeLessThanOrEqual(1);
      expect(f.seam).toBeGreaterThan(0);
      expect(f.seam).toBeLessThanOrEqual(1);
      // a squat keeps the box’s size, pressed rather than shrunk
      expect(f.wide * f.tall).toBeGreaterThan(0.98);
      expect(f.wide * f.tall).toBeLessThan(1.02);
    }
    const peaks = CHEST_KNOCK.filter((f, i, all) => f.lid > (all[i - 1]?.lid ?? 0) && f.lid >= (all[i + 1]?.lid ?? 0) && f.lid > 0.3);
    expect(peaks).toHaveLength(2);
    expect(peaks[1]!.lid).toBeLessThan(peaks[0]!.lid);
    // each knock lands: the lid back on the box and the box squatting a touch
    const landings = CHEST_KNOCK.filter((f) => f.lid === 0 && f.tall < 1);
    expect(landings.length).toBeGreaterThanOrEqual(2);
    // the seam is brightest while the lid is up
    const brightest = CHEST_KNOCK.reduce((best, f) => (f.seam > best.seam ? f : best));
    expect(brightest.lid).toBeGreaterThan(0.5);
    // it is all over within the first fifth of the loop, so the chest mostly rests
    expect(CHEST_KNOCK.filter((f) => f.lid > 0).every((f) => f.at < 0.2)).toBe(true);
    // a small jump: the lid never turns far enough to show its underside
    expect(CHEST_KNOCK_LIFT.deg).toBeLessThanOrEqual(8);
  });

  it('stands on a foot inside the shut chest’s box, under its body', () => {
    const [x, y] = CHEST_FOOT;
    expect(x).toBeGreaterThan(CHEST_BOX.x);
    expect(x).toBeLessThan(CHEST_BOX.x + CHEST_BOX.w);
    expect(y).toBeGreaterThan(CHEST_BOX.y);
    expect(y).toBeLessThan(CHEST_BOX.y + CHEST_BOX.h);
    // the body's box (what the chest stands on) ends at the foot
    const { body, shadow } = chestDrawing('common').layers;
    expect(body.box.y + body.box.h).toBeGreaterThanOrEqual(y);
    expect(shadow.box.y).toBeLessThanOrEqual(y + 2);
  });
});

describe('the join ticket', () => {
  it('sets its three tiles on the body, as far from the tear line as from the far edge', () => {
    const first = TICKET_ART_TILES[0]!;
    const last = TICKET_ART_TILES[TICKET_ART_TILES.length - 1]!;
    expect(TICKET_ART_TILES).toHaveLength(3);
    expect(first.x - TICKET_ART_TEAR).toBeCloseTo(TICKET_ART_BOX.width - (last.x + last.width));
    for (const tile of TICKET_ART_TILES) {
      expect(tile.y - 0).toBeCloseTo(TICKET_ART_BOX.height - (tile.y + tile.height));
    }
  });

  it('has a podium beside it on the same canvas: second, first and third standing on one line, the first tallest', () => {
    expect(PODIUM_ART_BLOCKS.map((b) => b.place)).toEqual([2, 1, 3]);
    const [second, first, third] = PODIUM_ART_BLOCKS;
    expect(first!.height).toBeGreaterThan(second!.height);
    expect(second!.height).toBeGreaterThan(third!.height);
    for (const b of PODIUM_ART_BLOCKS) {
      // inside the ticket's box, every foot on its bottom edge, with room on its face for its place
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(TICKET_ART_BOX.width);
      expect(b.y + b.height).toBe(TICKET_ART_BOX.height);
      expect(b.height).toBeGreaterThan(PODIUM_ART_NUMERAL.height + 4);
      expect(podiumBlockPath(b)).toMatch(/^M[\d. ]+V[\d. ]+A/);
    }
    // the star over the first, clear of its top
    const ys = PODIUM_ART_STAR.match(/-?\d+(?:\.\d+)?/g)!.map(Number).filter((_, i) => i % 2 === 1);
    expect(Math.max(...ys)).toBeLessThan(first!.y);
  });
});

/**
 * The lesson path's world (path-land.ts, path-landmark.ts) in the painted valley style. Every art rule holds: only what
 * both renderers draw alike, nothing outside the drawing, every reference resolved, and a size budget per unit's land,
 * since a path draws two or three at once.
 */
describe('the lesson path’s world', () => {
  const TONES = UNIT_TONES;

  /** The structural rules, for a drawing that is decorative or of its own size. */
  function sound(svg: string, viewBox?: string): number {
    const root = parse(svg);
    expect(root.name).toBe('svg');
    if (viewBox) expect(root.attrs.viewBox).toBe(viewBox);
    const ids = new Set<string>();
    let count = 0;
    walk(root, (e) => {
      count += 1;
      expect(ALLOWED.has(e.name), e.name).toBe(true);
      for (const [k, v] of Object.entries(e.attrs)) {
        expect(k.startsWith('on') || /href$/i.test(k), k).toBe(false);
        if (k !== 'xmlns') expect(v, `${k} on <${e.name}>`).not.toMatch(/NaN|Infinity|undefined|null/);
      }
      if (e.attrs.id) {
        expect(ids.has(e.attrs.id), `id ${e.attrs.id} twice`).toBe(false);
        ids.add(e.attrs.id);
      }
    });
    for (const m of svg.matchAll(/url\(#([^)]+)\)/g)) expect(ids.has(m[1]!), m[1]).toBe(true);
    expect(svg.replace('xmlns="http://www.w3.org/2000/svg"', '')).not.toMatch(/https?:|\/\/|<image|<script|<style|<text|<use|data:/i);
    return count;
  }

  it('draws every landmark, by day and by evening, labelled when named and hidden when not', () => {
    for (const landmark of PATH_LANDMARKS) {
      for (const dark of [false, true]) {
        checkSvg(pathLandmarkSvg({ landmark, dark, size: 132, title: landmark }), 132);
        const still = pathLandmarkSvg({ landmark, dark });
        sound(still, '0 0 120 120');
        expect(parse(still).attrs['aria-hidden']).toBe('true');
      }
      // twelve different places, not one drawing twelve times
      expect(new Set(PATH_LANDMARKS.map((l) => pathLandmarkSvg({ landmark: l, idPrefix: 'p' }))).size).toBe(PATH_LANDMARKS.length);
    }
  });

  it('puts each landmark’s moving part inside its canvas, and draws every kind of it', () => {
    for (const landmark of PATH_LANDMARKS) {
      const loop = PATH_LANDMARK_LOOP[landmark];
      expect(loop.x, landmark).toBeGreaterThanOrEqual(0);
      expect(loop.y, landmark).toBeGreaterThanOrEqual(0);
      expect(loop.x + loop.w, landmark).toBeLessThanOrEqual(120);
      expect(loop.y + loop.h, landmark).toBeLessThanOrEqual(120);
      for (const dark of [false, true]) sound(pathLoopSvg({ kind: loop.kind, dark, size: 24 }));
    }
  });

  it('draws the signpost where the path stops for now, by day and by evening', () => {
    for (const dark of [false, true]) sound(pathSignpostSvg({ dark, size: 96 }));
    expect(pathSignpostSvg({ idPrefix: 'a' })).not.toBe(pathSignpostSvg({ idPrefix: 'a', dark: true }));
    expect(() => pathSignpostSvg({ size: 0 })).toThrow(RangeError);
  });

  it('draws every look of a stop in every unit colour, base and face, by day and by evening', () => {
    for (const look of PATH_STOP_LOOKS) {
      for (const tone of TONES) {
        for (const dark of [false, true]) {
          for (const part of ['base', 'face'] as const) sound(pathStopSvg({ look, tone, part, dark }), `0 0 ${PATH_STOP_ART.box} ${PATH_STOP_ART.box}`);
        }
      }
    }
    // every look its own: the stop to do now in its unit's own colour, a shut one in slate
    const looks = PATH_STOP_LOOKS.map((look) => (['base', 'face'] as const).map((part) => pathStopSvg({ look, tone: 'clay', part, idPrefix: 's' })).join(''));
    // review and a finished topic are drawn as the stop to do now; the glyph and the stamp, set by the app, tell them apart
    expect(new Set(looks.filter((_, i) => PATH_STOP_LOOKS[i] !== 'review' && PATH_STOP_LOOKS[i] !== 'done')).size).toBe(PATH_STOP_LOOKS.length - 2);
    for (const dark of [false, true]) {
      const scheme = dark ? 'dark' : 'light';
      for (const tone of TONES) {
        const now = pathStopSvg({ look: 'current', tone, part: 'face', dark });
        expect(now, `${scheme} ${tone}`).toContain(PATH_STOP_TONES[scheme][tone].fill);
        expect(pathStopSvg({ look: 'current', tone, part: 'base', dark }), `${scheme} ${tone}`).toContain(PATH_STOP_TONES[scheme][tone].lip);
      }
      expect(pathStopSvg({ look: 'locked', tone: 'clay', part: 'face', dark })).toContain(PATH_REST[scheme].fill);
      expect(pathStopSvg({ look: 'locked', tone: 'clay', part: 'face', dark })).not.toContain(PATH_STOP_TONES[scheme].clay.fill);
    }
    expect(pathStopSvg({ look: 'current', tone: 'clay', part: 'face', idPrefix: 's' })).not.toBe(pathStopSvg({ look: 'current', tone: 'river', part: 'face', idPrefix: 's' }));
    // a finished topic keeps its chapter's own colour under its stamp
    expect(pathStopSvg({ look: 'done', tone: 'river', part: 'face', idPrefix: 's' })).not.toBe(pathStopSvg({ look: 'done', tone: 'clay', part: 'face', idPrefix: 's' }));
    expect(() => pathStopSvg({ look: 'gold' as PathStopLook, tone: 'clay', part: 'face' })).toThrow(RangeError);
  });

  it('weaves a unit’s kilim trim to any width, in the colours it is given', () => {
    for (const [w, h] of [[358, 14], [120, 12], [12, 14]] as const) {
      const svg = pathKilimSvg({ width: w, height: h, ink: '#0b290e', eye: '#72d577', idPrefix: 'k' });
      sound(svg, `0 0 ${w} ${h}`);
      expect(svg).toContain('#0b290e');
      expect(svg).toContain('#72d577');
    }
    expect(() => pathKilimSvg({ width: 0, height: 14, ink: '#000000', eye: '#ffffff' })).toThrow(RangeError);
  });

  it('draws a unit’s sandûq shut or open, by day and by evening, wrapped in its kilim', () => {
    const drawn = new Set<string>();
    for (const open of [false, true]) {
      for (const dark of [false, true]) {
        const svg = pathChestSvg({ open, dark, size: 80, idPrefix: 'c' });
        sound(svg, `0 0 ${PATH_STOP_ART.box} ${PATH_STOP_ART.box}`);
        drawn.add(svg);
      }
    }
    expect(drawn.size).toBe(4);
    // the same chest is the trophy stop's face, standing on the road rather than on a puck, whatever the unit's colour
    expect(pathStopSvg({ look: 'chest', tone: 'pine', part: 'face', idPrefix: 's' })).toBe(pathStopSvg({ look: 'chest', tone: 'rose', part: 'face', idPrefix: 's' }));
    expect(() => pathChestSvg({ size: -1 })).toThrow(RangeError);
  });

  it('keeps a finished topic’s tile in its unit’s colour until it melts into its seal, and lays a shut stop low as a stone', () => {
    const face = (look: PathStopLook): string => pathStopSvg({ look, tone: 'clay', part: 'face', idPrefix: 's' });
    // the same tile as the stop to do now until its seal takes its place, and the tile is never gold
    expect(face('done')).toBe(face('current'));
    expect(face('done')).not.toContain(PATH_GOLD.light.face);
    expect(face('refresh')).not.toBe(face('done'));
    // a shut stone lies flatter than a tile, the stop to do now stands a little prouder, and the stone has no light
    // along its edge
    expect(PATH_STOP_ART.stone).toBeLessThan(PATH_STOP_ART.side);
    expect(PATH_STOP_ART.side).toBeLessThan(PATH_STOP_ART.raised);
    expect(face('locked')).not.toContain('clip-path');
    expect(face('available')).toContain('clip-path');
  });

  it('draws every topic stop from straight above as its seal is, round and in the seal’s own place, its lip to the lower right', () => {
    const { cx, cy, rx, ry, side, raised } = PATH_STOP_ART;
    // a circle, its curves' handles at 0.5523 of its radius, exactly where the seal it becomes will lie
    expect([cx, cy, rx, ry]).toEqual([PATH_SEAL.cx, PATH_SEAL.cy, PATH_SEAL.r, PATH_SEAL.r]);
    for (const look of ['available', 'current', 'done', 'refresh', 'review'] as const) {
      expect(pathStopSvg({ look, tone: 'clay', part: 'face' }), look).toContain(tilePath(cx, cy, rx, ry, 0.5523));
    }
    // its thickness the face moved down and a little right, as the seal's lip is, deeper for the stop to do now
    expect(pathStopSvg({ look: 'available', tone: 'clay', part: 'base' })).toContain(tilePath(cx + 1, cy + side, rx, ry, 0.5523));
    expect(pathStopSvg({ look: 'current', tone: 'clay', part: 'base' })).toContain(tilePath(cx + 1, cy + raised, rx, ry, 0.5523));
    // a shut one a touch smaller, in slate
    expect(pathStopSvg({ look: 'locked', tone: 'clay', part: 'face' })).toContain(tilePath(cx, cy, rx - 2, ry - 2, 0.5523));
  });

  it('stands each unit’s milestone on its drum, slate until its chapter is won, then gold', () => {
    const view = `0 0 ${PATH_MILESTONE_ART.w} ${PATH_MILESTONE_ART.h}`;
    for (const dark of [false, true]) {
      for (const won of [false, true]) {
        for (const part of ['base', 'face'] as const) sound(pathMilestoneSvg({ won, part, dark }), view);
      }
      const scheme = dark ? 'dark' : 'light';
      expect(pathMilestoneSvg({ won: true, part: 'face', dark })).toContain(PATH_GOLD[scheme].face);
      expect(pathMilestoneSvg({ won: false, part: 'face', dark })).toContain(PATH_REST[scheme].fill);
      expect(pathMilestoneSvg({ won: false, part: 'face', dark })).not.toContain(PATH_GOLD[scheme].face);
    }
    expect(() => pathMilestoneSvg({ won: true, part: 'face', size: 0 })).toThrow(RangeError);
  });

  it('turns a finished topic into a round seal of deep red wax, an apple pressed in for each round, gold at three', () => {
    const view = `0 0 ${PATH_STOP_ART.box} ${PATH_STOP_ART.box}`;
    // the apples pressed in: each apple's stem is its one bend drawn as a quadratic, so the last path with any is their
    // face, holding a stem for each apple
    const applesIn = (svg: string): number => {
      const d = [...svg.matchAll(/<path d="([^"]*)"/g)].map((m) => m[1]!).filter((p) => p.includes('Q')).at(-1);
      return d ? (d.match(/Q/g) ?? []).length : 0;
    };
    for (const dark of [false, true]) {
      const scheme = dark ? 'dark' : 'light';
      for (const part of ['whole', 'pour', 'seal', 'blob', 'splash'] as const) {
        for (const gold of [false, true]) for (const apples of [1, 2, 3]) sound(pathWaxSvg({ seed: 's:a', part, gold, apples, dark, idPrefix: 'w' }), view);
      }
      sound(pathWaxSvg({ seed: 's:a', worn: true, dark }), view);
      // deep red on every chapter, and gold
      const red = pathWaxColours(dark);
      expect(red).toEqual(PATH_WAX.red[scheme]);
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(red.face.slice(i, i + 2), 16)) as [number, number, number];
      expect(r).toBeGreaterThan(2.5 * g);
      expect(r).toBeGreaterThan(2.5 * b);
      expect(pathWaxSvg({ seed: 's:a', dark })).toContain(red.face);
      expect(pathWaxSvg({ seed: 's:a', gold: true, dark })).toContain(PATH_WAX.gold[scheme].face);
      expect(pathWaxSvg({ seed: 's:a', gold: true, dark })).not.toContain(red.face);
      // the flame that gilds it is painted in Hevalo's fire colours, three flat layers: a deep red-orange shell, a saffron
      // body and a pale heart, each a step inside the last
      const flame = fireColours({ stage: 'campfire', scheme }).tongues;
      for (const part of ['shell', 'body', 'heart'] as const) sound(pathSealFireSvg({ part, dark, idPrefix: 'f' }), view);
      expect(pathSealFireSvg({ part: 'shell', dark })).toContain(flame.outer[0]);
      expect(pathSealFireSvg({ part: 'body', dark })).toContain(flame.core[0]);
      expect(pathSealFireSvg({ part: 'heart', dark })).toContain(flame.heart[0]);
      // glossy, a streak or two on its lip; worn, matte and dulled, none of its colours left as they were
      expect(pathWaxSvg({ seed: 's:a', dark })).toContain(red.gloss);
      const worn = pathWaxSvg({ seed: 's:a', worn: true, dark });
      for (const colour of [red.face, red.light, red.gloss]) expect(worn).not.toContain(colour);
    }
    // the same stop's seal is the same every time; another stop's edge settles its own way
    expect(pathWaxSvg({ seed: 's:a' })).toBe(pathWaxSvg({ seed: 's:a' }));
    expect(pathWaxSvg({ seed: 's:a' })).not.toBe(pathWaxSvg({ seed: 's:b' }));
    // round, about the tile's width, in its place: its face's edge within a few points of its radius all round
    const { cx, cy, r } = PATH_SEAL;
    expect(r).toBe(PATH_STOP_ART.rx);
    for (const seed of ['s:a', 's:b', 's:c', 's:d', 's:e']) {
      const face = new RegExp(`<path d="([^"]*)" fill="${pathWaxColours(false).face}"/>`).exec(pathWaxSvg({ seed, part: 'pour' }))![1]!;
      const nums = face.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
      for (let i = 0; i + 1 < nums.length; i += 2) {
        const out = Math.hypot(nums[i]! - cx, nums[i + 1]! - cy);
        expect(out, seed).toBeGreaterThan(r * 0.92);
        expect(out, seed).toBeLessThan(r * 1.08);
      }
    }
    // pressed in it, an apple for each round: the pour alone has none, the pressed face alone and the whole seal those,
    // at any size
    for (const apples of [1, 2, 3]) {
      expect(applesIn(pathWaxSvg({ part: 'seal', apples }))).toBe(apples);
      expect(applesIn(pathWaxSvg({ apples }))).toBe(apples);
      expect(applesIn(pathWaxSvg({ apples, size: 40 }))).toBe(apples);
    }
    expect(applesIn(pathWaxSvg({ part: 'pour' }))).toBe(0);
    // the stamp is the icon set's Stamp glyph, its block and pad as wide as the seal: the glyph's 256 square drawn so that
    // 24 to 232 of it fills the stamp's canvas
    expect(PATH_STAMP_TOOL.icon.size).toBeCloseTo((256 / 208) * PATH_STAMP_TOOL.w, 3);
    expect(PATH_STAMP_TOOL.icon.x).toBeCloseTo((-24 / 208) * PATH_STAMP_TOOL.w, 3);
    expect(PATH_STAMP_TOOL.icon.y).toBeCloseTo((-8 / 208) * PATH_STAMP_TOOL.w, 3);
    expect(((224 - 32) / 208) * PATH_STAMP_TOOL.w).toBeCloseTo(PATH_SEAL.r * 2, 0);
    expect(PATH_STAMP_TOOL.h / PATH_STAMP_TOOL.w).toBeCloseTo(232 / 208, 1);
    expect(() => pathWaxSvg({ size: 0 })).toThrow(RangeError);
    expect(() => pathWaxSvg({ part: 'drip' as 'blob' })).toThrow(RangeError);
    expect(() => pathSealFireSvg({ part: 'smoke' as 'shell' })).toThrow(RangeError);
    // one sheet of flame as wide as the seal, rising in licks, the tallest as tall as the flame and the others shorter
    const tops = (part: 'shell' | 'body' | 'heart'): number => {
      const points = (/ d="([^"]+)"/.exec(pathSealFireSvg({ part }))?.[1] ?? '').match(/-?\d+(?:\.\d+)?/g)!.map(Number);
      return Math.min(...points.filter((_, i) => i % 2 === 1));
    };
    expect(tops('shell')).toBeLessThan(tops('body'));
    expect(tops('body')).toBeLessThan(tops('heart'));
    expect(PATH_SEAL.cy - tops('shell')).toBeCloseTo(PATH_SEAL_FLAME.tall, 0);
    expect(Math.max(...PATH_SEAL_FLAME.licks)).toBe(1);
    expect(new Set(PATH_SEAL_FLAME.licks).size).toBe(PATH_SEAL_FLAME.licks.length);
  });

  it('builds the sandûq in parts that open: its body, its shut lid, and the open lid over its gold', () => {
    for (const part of PATH_CHEST_PARTS) for (const open of [false, true]) sound(pathChestSvg({ open, part, idPrefix: 'p' }), `0 0 ${PATH_STOP_ART.box} ${PATH_STOP_ART.box}`);
    // shut, the whole chest is its body under its lid; open, its body under the thrown-back lid
    const paths = (svg: string): number => (svg.match(/<path/g) ?? []).length;
    expect(paths(pathChestSvg({ part: 'whole' }))).toBe(paths(pathChestSvg({ part: 'body' })) + paths(pathChestSvg({ part: 'lid' })));
    expect(paths(pathChestSvg({ open: true, part: 'whole' }))).toBe(paths(pathChestSvg({ open: true, part: 'body' })) + paths(pathChestSvg({ open: true, part: 'open' })));
    sound(pathCoinSvg({ size: 18 }), '0 0 24 24');
    expect(() => pathChestSvg({ part: 'hinge' as 'lid' })).toThrow(RangeError);
  });
});

/**
 * Each chapter's vignette in its banner (chapter-art.ts): one drawing a chapter, with its one moving part apart, under
 * the same rules as the road, and light enough to sit in a banner that is always on screen.
 */
describe('the chapters’ vignettes', () => {
  function sound(svg: string): void {
    const root = parse(svg);
    expect(root.name).toBe('svg');
    expect(root.attrs['aria-hidden']).toBe('true');
    const ids = new Set<string>();
    walk(root, (e) => {
      expect(ALLOWED.has(e.name), e.name).toBe(true);
      if (e.attrs.id) {
        expect(ids.has(e.attrs.id), `id ${e.attrs.id} twice`).toBe(false);
        ids.add(e.attrs.id);
      }
      for (const [k, v] of Object.entries(e.attrs)) if (k !== 'xmlns') expect(v, `${k} on <${e.name}>`).not.toMatch(/NaN|Infinity|undefined|null/);
    });
    for (const m of svg.matchAll(/url\(#([^)]+)\)/g)) expect(ids.has(m[1]!), m[1]).toBe(true);
    expect(svg.replace('xmlns="http://www.w3.org/2000/svg"', '')).not.toMatch(/https?:|\/\/|<image|<script|<style|<text|<use|data:/i);
  }

  it('draws twelve different vignettes, each still and its moving part, inside the banner’s light budget', () => {
    expect(CHAPTER_ART_IDS).toHaveLength(12);
    const stills = CHAPTER_ART_IDS.map((chapter) => chapterArtSvg({ chapter, ground: '#479c4d', idPrefix: 'v' }));
    expect(new Set(stills).size).toBe(12);
    for (const [i, chapter] of CHAPTER_ART_IDS.entries()) {
      sound(stills[i]!);
      expect(parse(stills[i]!).attrs.viewBox).toBe(`0 0 ${CHAPTER_ART.w} ${CHAPTER_ART.h}`);
      // it stands on the banner's own darker colour
      expect(stills[i], chapter).toContain('fill="#479c4d"');
      expect(stills[i]!.length, chapter).toBeLessThan(16_000);
      sound(chapterArtSvg({ chapter, part: 'loop', height: 30 }));
    }
  });

  it('keeps each moving part, and the point it turns about, inside its canvas', () => {
    for (const chapter of CHAPTER_ART_IDS) {
      const loop = CHAPTER_ART_LOOP[chapter];
      expect(CHAPTER_LOOP_KINDS, chapter).toContain(loop.kind);
      expect(loop.x, chapter).toBeGreaterThanOrEqual(0);
      expect(loop.y, chapter).toBeGreaterThanOrEqual(0);
      expect(loop.x + loop.w, chapter).toBeLessThanOrEqual(CHAPTER_ART.w);
      expect(loop.y + loop.h, chapter).toBeLessThanOrEqual(CHAPTER_ART.h);
      expect(loop.px, chapter).toBeGreaterThanOrEqual(0);
      expect(loop.py, chapter).toBeLessThanOrEqual(CHAPTER_ART.h);
    }
  });

  it('gives each chapter of the road its vignette in turn, starting again after twelve, and refuses what it cannot draw', () => {
    expect(chapterArtOf(0)).toBe('door');
    expect(chapterArtOf(3)).toBe('market');
    expect(chapterArtOf(12)).toBe('door');
    expect(chapterArtOf(-1)).toBe('tembur');
    // Hevalo peeks out of the first chapter's door in his own drawing, under the vignette's own ids
    expect(chapterArtSvg({ chapter: 'door', idPrefix: 'a' })).not.toBe(chapterArtSvg({ chapter: 'door', idPrefix: 'b' }));
    expect(() => chapterArtSvg({ chapter: 'castle' as 'door' })).toThrow(RangeError);
    expect(() => chapterArtSvg({ chapter: 'door', ground: 'green' })).toThrow(RangeError);
    expect(() => chapterArtSvg({ chapter: 'door', height: 0 })).toThrow(RangeError);
  });
});

/** The little scenes beside the road (path-scenes.ts): their props and moving pieces. */
describe('the scenes beside the road', () => {
  it('draws every prop and sprite of every scene by day and by evening, inside its scene', () => {
    for (const scene of PATH_SCENE_IDS) {
      const layout = PATH_SCENES[scene];
      for (const [prop, box] of [...Object.entries(layout.back), ...Object.entries(layout.front)]) {
        expect(box.x + box.w, `${scene} ${prop}`).toBeLessThanOrEqual(PATH_SCENE_BOX.w);
        expect(box.y + box.h, `${scene} ${prop}`).toBeLessThanOrEqual(PATH_SCENE_BOX.h);
        if (scene === 'apple' && prop === 'apple') continue;
        for (const dark of [false, true]) checkSvgLike(pathScenePropSvg({ scene, prop, dark, idPrefix: 'q' }));
      }
      // what gives turns about a root on the screen's edge, and a character runs on below only a little way
      for (const root of Object.values(layout.gives)) expect(root.x, scene).toBe(0);
      expect(layout.below, scene).toBeGreaterThanOrEqual(0);
      expect(layout.below, scene).toBeLessThanOrEqual(PATH_SCENE_BOX.h / 2);
    }
    for (const sprite of PATH_SCENE_SPRITES) {
      const box = PATH_SCENE_SPRITE_BOX[sprite];
      for (const dark of [false, true]) {
        const svg = pathSceneSpriteSvg({ sprite, dark, idPrefix: 'r' });
        checkSvgLike(svg);
        expect(parse(svg).attrs.viewBox).toBe(`0 0 ${box.w} ${box.h}`);
      }
    }
    // the letters are chalked on the slate
    const slate = PATH_SCENES.slate.front.slate!;
    for (const l of PATH_SLATE_LETTERS) {
      expect(l.x).toBeGreaterThanOrEqual(slate.x);
      expect(l.x + PATH_SCENE_SPRITE_BOX[l.sprite].w).toBeLessThanOrEqual(slate.x + slate.w);
      expect(l.y).toBeGreaterThanOrEqual(slate.y);
      expect(l.y + PATH_SCENE_SPRITE_BOX[l.sprite].h).toBeLessThanOrEqual(slate.y + slate.h);
    }
    expect(() => pathScenePropSvg({ scene: 'apple', prop: 'moon' })).toThrow(RangeError);
  });

  it('takes the apple bite by bite: each bite its own drawing, until only the core is left', () => {
    const stages = (['apple-0', 'apple-1', 'apple-2', 'apple-3', 'apple-4', 'core'] as const).map((sprite) => pathSceneSpriteSvg({ sprite, idPrefix: 'b' }));
    expect(new Set(stages).size).toBe(6);
    // a bitten apple shows its cream flesh where the bites went in; a whole one shows none
    expect(stages[0]).not.toContain('#fbf0d6');
    for (const bitten of stages.slice(1, 5)) expect(bitten).toContain('#fbf0d6');
  });

  it('draws each character’s scene at rest as one still picture, for a page that cannot move', () => {
    for (const scene of ['apple', 'tea', 'slate'] as const) {
      const still = pathSceneStill(scene, { idPrefix: 'st' });
      checkSvgLike(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PATH_SCENE_BOX.w} ${PATH_SCENE_BOX.h}" aria-hidden="true">${still}</svg>`);
      expect(pathSceneStill(scene, { idPrefix: 'st' })).toBe(still);
    }
    // the apple hangs whole at his mouth, not yet bitten
    expect(pathSceneStill('apple')).not.toContain('#fbf0d6');
    expect(() => pathSceneStill('letter' as 'apple')).toThrow(RangeError);
  });

  /** The structural rules, for a decorative piece of a scene. */
  function checkSvgLike(svg: string): void {
    const root = parse(svg);
    expect(root.attrs['aria-hidden']).toBe('true');
    const ids = new Set<string>();
    walk(root, (e) => {
      expect(ALLOWED.has(e.name), e.name).toBe(true);
      if (e.attrs.id) ids.add(e.attrs.id);
      for (const [k, v] of Object.entries(e.attrs)) if (k !== 'xmlns') expect(v, `${k} on <${e.name}>`).not.toMatch(/NaN|Infinity|undefined|null/);
    });
    for (const m of svg.matchAll(/url\(#([^)]+)\)/g)) expect(ids.has(m[1]!), m[1]).toBe(true);
    expect(svg.replace('xmlns="http://www.w3.org/2000/svg"', '')).not.toMatch(/https?:|\/\/|<image|<script|<style|<text|<use|data:/i);
  }
});

describe('the learner’s tree', () => {
  const stages = Array.from({ length: TREE_STAGES }, (_, i) => i as TreeStage);
  const count = (svg: string, tag: string): number => svg.split(`<${tag}`).length - 1;

  it('draws every kind at every stage, in every state, as a valid, self-contained picture', () => {
    for (const species of TREE_SPECIES) {
      for (const stage of stages) {
        for (const health of TREE_HEALTHS) {
          const svg = treeSvg({ species, stage, health, size: 240, title: 'A tree' });
          checkSvg(svg, 240);
          // light enough to draw many of on a page of profiles
          expect(svg.length, `${species} ${stage} ${health}`).toBeLessThan(80_000);
        }
      }
    }
  });

  it('is the same picture every time, with ids of its own beside another on the page', () => {
    const one = treeSvg({ species: 'beru', stage: 6, title: 'Oak' });
    expect(treeSvg({ species: 'beru', stage: 6, title: 'Oak' })).toBe(one);
    const a = checkSvg(treeSvg({ species: 'beru', stage: 6, title: 'Oak', idPrefix: 'a' }), 240);
    const b = checkSvg(treeSvg({ species: 'beru', stage: 6, title: 'Oak', idPrefix: 'b' }), 240);
    for (const id of a) expect(b.has(id)).toBe(false);
    // a kind, a stage and a state each have their own ids too, so two trees on a page never share a clip
    const other = checkSvg(treeSvg({ species: 'beru', stage: 6, health: 'thirsty', title: 'Oak' }), 240);
    for (const id of checkSvg(one, 240)) expect(other.has(id)).toBe(false);
  });

  it('grows: each stage is its own drawing, and there is more of it each time from the sprout on', () => {
    for (const species of TREE_SPECIES) {
      const drawn = stages.map((stage) => treeSvg({ species, stage, title: 'A tree' }));
      expect(new Set(drawn).size).toBe(TREE_STAGES);
      // a grown tree's crown is made of more masses at each stage: more clips, more paths
      for (const stage of [4, 5, 6] as const) expect(count(drawn[stage]!, 'path'), `${species} ${stage}`).toBeGreaterThan(count(drawn[stage - 1]!, 'path'));
    }
  });

  it('shows how it fares: each state is drawn differently, and a withered tree has lost most of its crown', () => {
    for (const species of TREE_SPECIES) {
      for (const stage of [1, 2, 3, 6] as const) {
        const drawn = TREE_HEALTHS.map((health) => treeSvg({ species, stage, health, title: 'A tree' }));
        expect(new Set(drawn).size, `${species} ${stage}`).toBe(TREE_HEALTHS.length);
      }
      // what is left of a withered tree is far less drawing than the tree in leaf, whatever its crown is made of
      expect(count(treeSvg({ species, stage: 6, health: 'withered', title: 'A tree' }), 'path'), species).toBeLessThan(count(treeSvg({ species, stage: 6, title: 'A tree' }), 'path') * 0.75);
    }
  });

  it('bears on the great tree what the kind bears: fruit, blossom, ribbons or lights, and nothing once it wilts', () => {
    // the pomegranate's fruit and the night tree's lights are in colours no leaf of theirs has
    expect(treeSvg({ species: 'hinar', stage: 6, title: 'x' })).toContain('#e23a36');
    expect(treeSvg({ species: 'hinar', stage: 4, title: 'x' })).not.toContain('#e23a36');
    expect(treeSvg({ species: 'hinar', stage: 6, health: 'wilting', title: 'x' })).not.toContain('#e23a36');
    expect(treeSvg({ species: 'sev', stage: 6, title: 'x' })).toContain('radialGradient');
    expect(treeSvg({ species: 'miraz', stage: 6, title: 'x' })).toContain('#3aa3e8');
    expect(treeSvg({ species: 'behiv', stage: 6, title: 'x' })).toContain('#fff4f7');
  });

  it('starts as the kind’s own seed, half in the earth and cracked along its top, and the seed is what moves when it is watered', () => {
    const seeds = new Set(TREE_SPECIES.map((species) => treeSvg({ species, stage: 0, title: 'A seed', idPrefix: 's' })));
    expect(seeds.size).toBe(TREE_SPECIES.length);
    // the green light in its crack while it is watered, and none once it has gone without
    expect(treeSvg({ species: 'beru', stage: 0, title: 'x' })).toContain('#e6ff8f');
    expect(treeSvg({ species: 'beru', stage: 0, health: 'withered', title: 'x' })).not.toContain('#e6ff8f');
    // no glow round it: it lies in its own shade in the earth, which is drawn up over it in front
    expect(treeSvg({ species: 'beru', stage: 0, title: 'x' })).not.toContain('radialGradient');
    expect(treeSvg({ species: 'beru', stage: 0, part: 'front', title: 'x' })).toContain('<path');
    // the seed is the plant's layer, not the ground's: an acorn's own brown is in the one and not the other
    expect(treeSvg({ species: 'beru', stage: 0, part: 'plant', title: 'x' })).toContain('#b9803a');
    expect(treeSvg({ species: 'beru', stage: 0, part: 'ground', title: 'x' })).not.toContain('#b9803a');
    // the sprout's split coat lies at its foot, still on the ground: in the ground and front layers, not the plant's
    expect(treeSvg({ species: 'beru', stage: 1, part: 'ground', title: 'x' })).toContain('#b9803a');
    expect(treeSvg({ species: 'beru', stage: 1, part: 'front', title: 'x' })).toContain('#b9803a');
    expect(treeSvg({ species: 'beru', stage: 1, part: 'plant', title: 'x' })).not.toContain('#b9803a');
    expect(treeSvg({ species: 'beru', stage: 2, title: 'x' })).not.toContain('#b9803a');
  });

  it('is its own kind from the sapling on: a pine in tiers, a first flower on a tree that blossoms, its crown’s colour on top', () => {
    const sapling = (species: (typeof TREE_SPECIES)[number]): string => treeSvg({ species, stage: 2, title: 'x', idPrefix: 's' });
    // a pine's needles are many more blades than a broad-leaved sapling's few leaves
    expect(count(sapling('kaj'), 'path')).toBeGreaterThan(count(sapling('beru'), 'path') * 1.5);
    // the almond's sapling has a flower with its gold heart; the oak's has none
    expect(sapling('behiv')).toContain('#ffd76a');
    expect(sapling('beru')).not.toContain('#ffd76a');
    // the autumn tree and the night tree are green below and their own colour on top
    expect(sapling('payiz')).toContain('#eaa743');
    expect(sapling('sev')).toContain('#6d77a7');
    // and a tree in blossom is in flower from its first crown
    expect(treeSvg({ species: 'behiv', stage: 3, title: 'x' })).toContain('#ffd76a');
  });

  it('lays something of its own under the great tree, and takes it away again when the tree is left to wilt', () => {
    // the pool at the willow's foot, the lantern by the wish tree
    expect(treeSvg({ species: 'bi', stage: 6, title: 'x' })).toContain('#49a7dc');
    expect(treeSvg({ species: 'bi', stage: 5, title: 'x' })).not.toContain('#49a7dc');
    expect(treeSvg({ species: 'bi', stage: 6, health: 'wilting', title: 'x' })).not.toContain('#49a7dc');
    expect(treeSvg({ species: 'miraz', stage: 6, part: 'ground', title: 'x' })).toContain('#ffd76a');
    // it lies on the ground, so it stands still while the tree sways
    expect(treeSvg({ species: 'bi', stage: 6, part: 'plant', title: 'x' })).not.toContain('#49a7dc');
  });

  it('comes in layers that are the whole between them: the ground, which stands still, the plant on it, its swing and its front', () => {
    for (const species of ['beru', 'bi', 'kaj'] as const) {
      for (const stage of [0, 2, 6] as const) {
        const whole = treeSvg({ species, stage, title: 'A tree' });
        const ground = treeSvg({ species, stage, part: 'ground', title: 'A tree' });
        const plant = treeSvg({ species, stage, part: 'plant', title: 'A tree' });
        const more = (['crown', 'swing', 'front'] as const).map((part) => treeSvg({ species, stage, part, title: 'A tree' }));
        checkSvg(ground, 240);
        checkSvg(plant, 240);
        for (const tag of ['path', 'ellipse']) expect(count(ground, tag) + count(plant, tag) + more.reduce((a, svg) => a + count(svg, tag), 0), `${species} ${stage} ${tag}`).toBe(count(whole, tag));
        // the two can be on a page together
        const ids = checkSvg(ground, 240);
        for (const id of checkSvg(plant, 240)) expect(ids.has(id)).toBe(false);
      }
    }
    // the island is the ground's, the trunk the plant's and the nearer leaves the crown's
    const grows = (['plant', 'crown'] as const).reduce((a, part) => a + count(treeSvg({ species: 'beru', stage: 6, part, title: 'x' }), 'path'), 0);
    expect(grows).toBeGreaterThan(count(treeSvg({ species: 'beru', stage: 6, part: 'ground', title: 'x' }), 'path'));
    expect(count(treeSvg({ species: 'beru', stage: 6, part: 'crown', title: 'x' }), 'path')).toBeGreaterThan(count(treeSvg({ species: 'beru', stage: 6, part: 'plant', title: 'x' }), 'path') / 2);
    // a plant turns about its foot, which is inside the picture and low in it
    expect(TREE_FOOT.x).toBe(0.5);
    expect(TREE_FOOT.y).toBeGreaterThan(0.7);
    expect(TREE_FOOT.y).toBeLessThan(1);
  });

  it('knows which kinds it can draw, and gives each a colour of its own', () => {
    for (const species of TREE_SPECIES) expect(hasTreeArt(species)).toBe(true);
    expect(hasTreeArt('cactus')).toBe(false);
    expect(hasTreeArt('toString')).toBe(false);
    for (const species of TREE_SPECIES) expect(treeColour(species)).toMatch(/^#[0-9a-f]{6}$/);
    expect(treeColour('behiv')).not.toBe(treeColour('beru'));
  });

  it('draws the drop of water and the watering can as valid pictures, each with ids of its own', () => {
    const drop = checkSvg(waterDropSvg({ size: 24, title: 'Water' }), 24);
    const can = checkSvg(wateringCanSvg({ size: 96, title: 'Watering can' }), 96);
    for (const id of drop) expect(can.has(id)).toBe(false);
    expect(waterDropSvg({ title: 'Water' })).toBe(waterDropSvg({ title: 'Water' }));
    expect(() => wateringCanSvg({ size: -1 })).toThrow(RangeError);
  });

  it('paints a grown crown as hundreds of leaves laid one by one, the same each time, thinning as the tree dries', () => {
    // each leaf is a small almond of two curves; nothing of the crown or the wood is clipped, so only the island clips
    const leaves = (svg: string): number => (svg.match(/Q/g) ?? []).length / 2;
    const grown = (species: (typeof TREE_SPECIES)[number], health: (typeof TREE_HEALTHS)[number] = 'fresh'): string =>
      (['plant', 'crown'] as const).map((part) => treeSvg({ species, stage: 6, health, part, title: 'x' })).join('');
    for (const species of TREE_SPECIES) {
      expect(leaves(grown(species)), species).toBeGreaterThan(300);
      expect(count(treeSvg({ species, stage: 6, title: 'x' }), 'clipPath'), species).toBe(1);
      expect(leaves(grown(species, 'wilting')), species).toBeLessThan(leaves(grown(species)) * 0.85);
    }
    expect(treeSvg({ species: 'kaj', stage: 5, part: 'crown', title: 'x' })).toBe(treeSvg({ species: 'kaj', stage: 5, part: 'crown', title: 'x' }));
  });

  it('draws the willow as a fountain of sprays: most of its crown is leaves hung on curved twigs', () => {
    // more sprays at every stage
    for (const stage of [4, 5, 6] as const) expect(count(treeSvg({ species: 'bi', stage, title: 'x' }), 'path')).toBeGreaterThan(count(treeSvg({ species: 'bi', stage: (stage - 1) as 3 | 4 | 5, title: 'x' }), 'path'));
    // withered, its twigs are bare: the wood's colours only, none of its greens
    const bare = treeSvg({ species: 'bi', stage: 6, health: 'withered', title: 'x' });
    expect(bare).not.toContain('#89a65d');
    expect(treeSvg({ species: 'bi', stage: 6, title: 'x' })).toContain('#89a65d');
  });

  it('knows the sky of an hour: dawn, day, dusk and night, round the clock', () => {
    expect([0, 4, 5, 7, 8, 12, 16, 17, 19, 20, 23].map(treeSkyAt)).toEqual(['night', 'night', 'dawn', 'dawn', 'day', 'day', 'day', 'dusk', 'dusk', 'night', 'night']);
    for (let hour = 0; hour < 24; hour++) expect(TREE_SKIES).toContain(treeSkyAt(hour));
  });

  it('draws the scene a tree stands in for every sky, each its own picture, and fades it round a tree left dry', () => {
    const scenes = TREE_SKIES.map((sky) => treeSceneSvg({ sky, size: 360, title: 'The sky' }));
    for (const scene of scenes) checkSvg(scene, 360);
    expect(new Set(scenes).size).toBe(TREE_SKIES.length);
    // three ridges of mountains under every sky; stars only once the light goes
    for (const scene of scenes) expect(count(scene, 'path')).toBeGreaterThanOrEqual(3);
    expect(count(treeSceneSvg({ sky: 'night' }), 'circle')).toBeGreaterThan(count(treeSceneSvg({ sky: 'dusk' }), 'circle'));
    expect(count(treeSceneSvg({ sky: 'dusk' }), 'circle')).toBeGreaterThan(count(treeSceneSvg({ sky: 'day' }), 'circle'));
    // the same sky twice is the same string; dry, its colours have gone toward dust
    expect(treeSceneSvg({ sky: 'day' })).toBe(treeSceneSvg({ sky: 'day' }));
    expect(treeSceneSvg({ sky: 'day', dry: 1 })).not.toBe(treeSceneSvg({ sky: 'day' }));
    expect(treeSceneSvg({ sky: 'day' })).toContain('#52aeee');
    expect(treeSceneSvg({ sky: 'day', dry: 1 })).not.toContain('#52aeee');
    // it is light enough to sit behind every tree
    for (const scene of scenes) expect(scene.length).toBeLessThan(8_000);
    // two on a page keep their gradients apart
    const a = checkSvg(treeSceneSvg({ sky: 'dawn', title: 'The sky', idPrefix: 'a' }), 360);
    for (const id of checkSvg(treeSceneSvg({ sky: 'dawn', title: 'The sky', idPrefix: 'b' }), 360)) expect(a.has(id)).toBe(false);
    expect(() => treeSceneSvg({ sky: 'day', size: 0 })).toThrow(RangeError);
  });

  it('says what is in the air round a tree: its own kind of thing once it has a crown, and nothing round one left to wilt', () => {
    expect(treeAir('behiv', 5, 'fresh')).toBe('petals');
    expect(treeAir('payiz', 3, 'fresh')).toBe('leaves');
    expect(treeAir('sev', 6, 'thirsty')).toBe('fireflies');
    // before it has a crown, and for every other kind, light in the sun
    expect(treeAir('behiv', 2, 'fresh')).toBe('motes');
    expect(treeAir('beru', 6, 'fresh')).toBe('motes');
    // a thirsty tree has lost its light; a wilting or withered one has still air, whatever its kind
    expect(treeAir('beru', 6, 'thirsty')).toBeNull();
    expect(treeAir('behiv', 6, 'wilting')).toBeNull();
    expect(treeAir('sev', 6, 'withered')).toBeNull();
  });

  it('says where a plant’s top is in its picture and where water poured on it lands: lower for a seed, high for a great tree', () => {
    expect(TREE_TOP).toHaveLength(TREE_STAGES);
    expect(TREE_WATER_LANDS).toHaveLength(TREE_STAGES);
    for (const stage of stages) {
      // the water lands on the plant: under its top, and above its foot
      expect(TREE_WATER_LANDS[stage]).toBeGreaterThan(TREE_TOP[stage]);
      expect(TREE_WATER_LANDS[stage]).toBeLessThan(TREE_FOOT.y);
    }
    // a grown tree's top is higher in its picture at each stage
    for (const stage of [4, 5, 6] as const) expect(TREE_TOP[stage]).toBeLessThan(TREE_TOP[stage - 1]!);
    expect(TREE_TOP[0]).toBeGreaterThan(TREE_TOP[6]);
  });

  it('draws a cloud for each sky, in that sky’s colours', () => {
    const clouds = TREE_SKIES.map((sky) => treeCloudSvg({ sky, size: 120, title: 'A cloud' }));
    for (const cloud of clouds) checkSvg(cloud, 120);
    expect(new Set(clouds).size).toBe(TREE_SKIES.length);
    expect(treeCloudSvg({ sky: 'day' })).toContain('#ffffff');
    expect(treeCloudSvg({ sky: 'night' })).not.toContain('#ffffff');
  });

  it('refuses a size that is not one', () => {
    expect(() => treeSvg({ species: 'beru', stage: 3, size: 0 })).toThrow(RangeError);
    expect(() => treeSvg({ species: 'beru', stage: 3, idPrefix: 'a b' })).toThrow(RangeError);
  });

  it('draws the night sky’s moon as a horn that can be drawn: its way back is a wider round than the horn is tall', () => {
    // An arc whose radius is less than half its chord is no arc, and the renderers draw nothing for it.
    const moon = /A([\d.]+) [\d.]+ 0 1 0 [\d.]+ [\d.]+A([\d.]+) [\d.]+ 0 0 1 /.exec(treeSceneSvg({ sky: 'night' }));
    expect(moon).not.toBeNull();
    expect(Number(moon?.[2])).toBeGreaterThan(Number(moon?.[1]));
  });
});

/** The scene behind Home's "Today" card: the wheat field, the home and the three on the path under the sky of the learner's hour. */
describe('the scene behind the Today card', () => {
  it('is drawn the same every time for every sky, on a light and a dark screen, and passes as a drawing', () => {
    for (const sky of TREE_SKIES) {
      for (const dark of [false, true]) {
        const svg = todaySceneSvg({ sky, dark, size: 360, title: 'Today' });
        checkSvg(svg, 360);
        expect(todaySceneSvg({ sky, dark, size: 360, title: 'Today' })).toBe(svg);
        // light enough to sit behind a card on every visit, the three figures included
        expect(svg.length).toBeLessThan(40_000);
      }
    }
  });

  it('follows the hour, with a moon only at night, and is calmer on a dark screen', () => {
    expect(new Set(TREE_SKIES.map((sky) => todaySceneSvg({ sky }))).size).toBe(TREE_SKIES.length);
    const horn = /A3\.4 3\.4 0 1 0 /;
    expect(todaySceneSvg({ sky: 'night' })).toMatch(horn);
    for (const sky of ['dawn', 'day', 'dusk'] as const) expect(todaySceneSvg({ sky })).not.toMatch(horn);
    // By day the sky is the day's own; on a dark screen the same sky is blended toward the app's dusk.
    expect(todaySceneSvg({ sky: 'day' })).toContain(SKIES.day.air[0]);
    expect(todaySceneSvg({ sky: 'day', dark: true })).not.toContain(SKIES.day.air[0]);
  });

  it('has its slow life in the places the apps know, twinkling stars at night and motes of light by day, unless left out', () => {
    const at = (svg: string, kind: string): string[] => [...svg.matchAll(new RegExp(`class="${kind}" cx="([\\d.]+)" cy="([\\d.]+)"`, 'g'))].map((m) => `${m[1]} ${m[2]}`);
    expect(at(todaySceneSvg({ sky: 'night' }), 'today-twinkle')).toEqual(TODAY_SCENE_LIFE.stars.map(([x, y]) => `${x} ${y}`));
    expect(at(todaySceneSvg({ sky: 'day' }), 'today-mote')).toEqual(TODAY_SCENE_LIFE.motes.map(([x, y]) => `${x} ${y}`));
    expect(todaySceneSvg({ sky: 'day' })).not.toContain('today-twinkle');
    for (const sky of TREE_SKIES) expect(todaySceneSvg({ sky, life: false })).not.toMatch(/today-(twinkle|mote)/);
  });

  it('draws its land and its light as two layers that together are the whole scene, with no id in both', () => {
    for (const sky of TREE_SKIES) {
      const land = todaySceneSvg({ sky, layer: 'land', title: 'Today', idPrefix: 'td' });
      const light = todaySceneSvg({ sky, layer: 'light', title: 'Today', idPrefix: 'td' });
      const landIds = checkSvg(land, 360);
      for (const id of checkSvg(light, 360)) if (!id.endsWith('t')) expect(landIds.has(id), `${sky} ${id}`).toBe(false);
      // The sky's air is the land's; the sun or moon is the light's.
      expect(land).toContain(SKIES[sky].air[0]);
      expect(light).not.toContain(SKIES[sky].air[0]);
      expect(light).toContain(SKIES[sky].orb[3]);
      expect(land).not.toContain(SKIES[sky].orb[3]);
    }
  });

  it('keeps its ids its own, and refuses a size that is not one', () => {
    const a = checkSvg(todaySceneSvg({ sky: 'day', title: 'Today', idPrefix: 'a' }), 360);
    for (const id of checkSvg(todaySceneSvg({ sky: 'day', title: 'Today', idPrefix: 'b' }), 360)) expect(a.has(id)).toBe(false);
    expect(() => todaySceneSvg({ sky: 'day', size: -1 })).toThrow(RangeError);
  });
});

describe('the letters’ pictures', () => {
  it('draws the window at every hour, whole and layer by layer, every pigeon in every pose, and the envelope, each a valid picture', () => {
    for (const sky of TREE_SKIES) {
      checkSvg(letterWindowSvg({ sky, size: 120 }), 120);
      for (const part of LETTER_WINDOW_PARTS) checkSvg(letterWindowSvg({ sky, part, size: 120 }), 120);
    }
    for (let bird = 0; bird < LETTER_BIRDS.length; bird++) {
      for (const pose of PIGEON_POSES) {
        checkSvg(letterBirdSvg({ bird, pose, size: 120 }), 120);
        checkSvg(letterBirdSvg({ bird, pose, letter: true, facingLeft: true, size: 120 }), 120);
      }
      checkSvg(letterBirdSvg({ bird, portrait: true, size: 120 }), 120);
      checkSvg(letterBirdSvg({ bird, letter: true, shadow: false, size: 120 }), 120);
    }
    for (const pose of PIGEON_POSES) checkSvg(letterShadowSvg({ pose, letter: true, facingLeft: true, size: 120 }), 120);
    checkSvg(letterEnvelopeSvg({ size: 120 }), 120);
    checkSvg(letterEnvelopeSvg({ shadow: true, size: 120 }), 120);
    expect(() => letterWindowSvg({ part: 'roof' as never })).toThrow(RangeError);
  });

  it('gives every pigeon its own colour, and a letter in its beak only when it carries one and is awake', () => {
    const strip = (svg: string): string => svg.replace(/hv[0-9a-z]+/g, 'id');
    const perched = LETTER_BIRDS.map((_, bird) => strip(letterBirdSvg({ bird })));
    expect(new Set(perched).size).toBe(LETTER_BIRDS.length);
    // the wax on the letter in its beak
    expect(letterBirdSvg({ bird: 0, pose: 'wings-up', letter: true })).toContain('#d8493b');
    expect(letterBirdSvg({ bird: 0, pose: 'wings-up' })).not.toContain('#d8493b');
    expect(letterBirdSvg({ bird: 0, pose: 'sleep', letter: true })).not.toContain('#d8493b');
    // each pose is its own picture, so an app can show them in turn
    expect(new Set(PIGEON_POSES.map((pose) => strip(letterBirdSvg({ bird: 1, pose })))).size).toBe(PIGEON_POSES.length);
    expect(() => letterBirdSvg({ bird: LETTER_BIRDS.length })).toThrow(RangeError);
  });

  it('layers the window so the country moves behind a frame that holds still, the nearer the more', () => {
    const d = LETTER_WINDOW_DEPTH;
    expect([d.room, d.left, d.right, d.light]).toEqual([0, 0, 0, 0]);
    expect(d.near).toBeGreaterThan(d.far);
    expect(d.far).toBeGreaterThan(d.clouds);
    expect(d.clouds).toBeGreaterThan(d.sky);
    // the room is a wall with the window cut out of it, so whatever is behind shows only there
    expect(letterWindowSvg({ part: 'room' })).toContain('fill-rule="evenodd"');
  });

  it('stands a pigeon on the sill at a pigeon’s size, and flies it out wholly through the window before it goes behind the room', () => {
    expect(LETTER_SILL.y).toBeGreaterThan(LETTER_OPENING.y1);
    expect(LETTER_SILL.y).toBeLessThan(100);
    expect(LETTER_SILL.birdShare).toBeGreaterThan(0.3);
    expect(LETTER_SILL.birdShare).toBeLessThan(0.5);
    const keys = LETTER_FLIGHT.keys;
    expect(keys[0]).toMatchObject({ at: 0, x: 0, y: 0, scale: 1, seen: 1 });
    expect(keys[keys.length - 1]).toMatchObject({ at: 1, seen: 0 });
    for (let i = 1; i < keys.length; i++) expect(keys[i]!.at).toBeGreaterThan(keys[i - 1]!.at);
    // How far across its own square a pigeon reaches in any pose, with a letter, either way round.
    const reach = { x0: 0.24, x1: 0.88, y0: 0.21, y1: 0.86 };
    const share = LETTER_SILL.birdShare;
    const [cx, cy] = [LETTER_SILL.x / 120 - (share * LETTER_BIRD_FEET.x) / 120 + share / 2, LETTER_SILL.y / 120 - (share * LETTER_BIRD_FEET.y) / 120 + share / 2];
    const open = { x0: LETTER_OPENING.x0 / 120, x1: LETTER_OPENING.x1 / 120, y0: LETTER_OPENING.y0 / 120, y1: LETTER_OPENING.y1 / 120 };
    for (const k of keys.filter((key) => key.at >= LETTER_FLIGHT.behindAt)) {
      const size = share * k.scale;
      const [left, top] = [cx + k.x - size / 2, cy + k.y - size / 2];
      for (const [r0, r1] of [[reach.x0, reach.x1], [1 - reach.x1, 1 - reach.x0]] as const) {
        expect(left + size * r0).toBeGreaterThan(open.x0);
        expect(left + size * r1).toBeLessThan(open.x1);
      }
      expect(top + size * reach.y0).toBeGreaterThan(open.y0);
      expect(top + size * reach.y1).toBeLessThan(open.y1);
    }
  });
});

describe('the pigeon at play', () => {
  it('runs each play from its start to its end, in order, with pictures the pigeon has', () => {
    for (const play of Object.values(LETTER_PLAY)) {
      for (const track of [play.moves, play.poses.map(([at]) => ({ at })), play.letter]) {
        for (let i = 1; i < track.length; i++) expect(track[i]!.at).toBeGreaterThanOrEqual(track[i - 1]!.at);
        if (track.length) expect(track[0]!.at).toBe(0);
      }
      expect(play.moves[play.moves.length - 1]!.at).toBe(1);
      for (const [, pose] of play.poses) expect(PIGEON_POSES).toContain(pose);
    }
  });

  it('hands over to the flight and from the landing without a jump: in its place, upright, the letter in its beak', () => {
    const still = { x: 0, y: 0, tilt: 0, sx: 1, sy: 1 };
    const before = LETTER_PLAY.before;
    expect(before.moves[before.moves.length - 1]).toMatchObject(still);
    expect(before.poses[before.poses.length - 1]!.slice(1)).toEqual(['perched', true]);
    const after = LETTER_PLAY.after;
    expect(after.poses[0]!.slice(1)).toEqual(['perched', true]);
    // a bird sent on starts as it was left, its letter lying before it, and ends ready to fly with it
    const fetch = LETTER_PLAY.fetch;
    expect(fetch.letterAt).toBe(after.letterAt);
    expect(fetch.letter[0]).toMatchObject({ y: 0, seen: 1 });
    // a bird at somebody's window faces back toward its own way in, so it turns round to fly off the way every bird goes
    expect(fetch.moves[fetch.moves.length - 1]).toMatchObject({ ...still, sx: -1 });
    expect(fetch.poses[fetch.poses.length - 1]!.slice(1)).toEqual(['perched', true]);
    // answered, it takes the answer that dropped where its own letter lay, and ends as ready to fly
    const take = LETTER_PLAY.take;
    expect(take.letterAt).toBe(after.letterAt);
    expect(take.moves[take.moves.length - 1]).toMatchObject({ ...still, sx: -1 });
    expect(take.poses[take.poses.length - 1]!.slice(1)).toEqual(['perched', true]);
    expect(after.moves[after.moves.length - 1]).toMatchObject(still);
    // the idle play goes round and round, so it ends as it begins
    const idle = LETTER_PLAY.idle;
    expect(idle.moves[idle.moves.length - 1]).toMatchObject(still);
    expect(idle.poses[0]!.slice(1)).toEqual(['perched', false]);
    // turned round on the spot, it ends facing the other way, as it stood
    const turn = LETTER_PLAY.turn;
    expect(turn.moves[0]).toMatchObject(still);
    expect(turn.moves[turn.moves.length - 1]).toMatchObject({ ...still, sx: -1 });
    expect(turn.poses[turn.poses.length - 1]!.slice(1)).toEqual(['perched', false]);
  });

  it('never leans with a letter in its beak, so the letter never swings below the sill', () => {
    for (const play of [...Object.values(LETTER_PLAY), ...Object.values(LETTER_PLAY_BESIDE)]) {
      const heldAt = (t: number): boolean => {
        let held = false;
        for (const [at, pose, letter] of play.poses) if (at <= t) held = letter && pose !== 'happy' && pose !== 'sleep' && pose !== 'peck';
        return held;
      };
      // read straight between the keys, which leans more near a key than the eased motion does
      const tiltAt = (t: number): number => {
        const i = play.moves.findIndex((m) => m.at >= t);
        if (i <= 0) return play.moves[Math.max(0, i)]!.tilt;
        const [a, b] = [play.moves[i - 1]!, play.moves[i]!];
        return a.tilt + (b.tilt - a.tilt) * ((t - a.at) / (b.at - a.at || 1));
      };
      for (let t = 0; t <= 1; t += 0.002) if (heldAt(t)) expect(Math.abs(tiltAt(t))).toBeLessThan(2);
    }
  });

  it('turns round as a round bird does: three-quarters, facing you, three-quarters, and only facing you does it change sides', () => {
    const facing = new Set(['front', 'hello']);
    for (const play of [...Object.values(LETTER_PLAY), ...Object.values(LETTER_PLAY_BESIDE)]) {
      const poseAt = (t: number): string => {
        let pose = play.poses[0]![1] as string;
        for (const [at, p] of play.poses) if (at <= t) pose = p;
        return pose;
      };
      // the side it faces changes in a single step, never through a squeeze, and while it faces you
      for (let i = 1; i < play.moves.length; i++) {
        const [a, b] = [play.moves[i - 1]!, play.moves[i]!];
        if (Math.sign(a.sx) === Math.sign(b.sx)) continue;
        expect(b.at - a.at).toBeLessThan(0.001);
        expect(facing.has(poseAt(a.at))).toBe(true);
        expect(facing.has(poseAt(b.at))).toBe(true);
      }
      for (const m of play.moves) expect(Math.abs(Math.abs(m.sx) - 1)).toBeLessThan(0.1);
      // it never jumps from side on to facing you, or back, without the three-quarter turn between
      play.poses.forEach(([, pose], i) => {
        const next = play.poses[i + 1]?.[1];
        if (next === undefined) return;
        if (facing.has(pose)) expect(['turn', 'front', 'hello']).toContain(next);
        if (facing.has(next)) expect(['turn', 'front', 'hello']).toContain(pose);
      });
    }
  });

  it('shows exactly one picture of the pigeon at every moment of every play', () => {
    for (const play of Object.values(LETTER_PLAY)) {
      const shows = letterPlayShows(play);
      const seenAt = (show: (typeof shows)[number], t: number): number => {
        let seen = 0;
        for (const [at, s] of show.steps) if (at <= t) seen = s;
        return seen;
      };
      for (let t = 0; t <= 1; t += 0.01) expect(shows.reduce((sum, show) => sum + seenAt(show, t), 0)).toBe(1);
    }
  });

  it('casts a shadow of the bird and of the letter it holds, which the window can lay on the sill by itself', () => {
    // drawn with the pigeon unless the window lays it, and with a second shape for a letter in its beak
    const blots = (svg: string): number => (svg.match(/<ellipse/g) ?? []).length;
    expect(blots(letterShadowSvg({ letter: true }))).toBe(blots(letterShadowSvg()) + 1);
    expect(blots(letterShadowSvg({ pose: 'happy', letter: true }))).toBe(blots(letterShadowSvg({ pose: 'happy' })));
    const shaded = letterBirdSvg({ bird: 2, letter: true, idPrefix: 'x' });
    const bare = letterBirdSvg({ bird: 2, letter: true, shadow: false, idPrefix: 'x' });
    expect(blots(shaded) - blots(bare)).toBe(blots(letterShadowSvg({ letter: true })));
  });

  it('keeps the shadows on the sill, fainter while the pigeon or the letter is up, and the letter’s with the letter in its beak', () => {
    for (const play of Object.values(LETTER_PLAY)) {
      const shadow = letterPlayShadow(play);
      shadow.moves.forEach((k, i) => {
        const m = play.moves[i]!;
        // on the ground it is all there; up in a hop it is less, and never gone
        if (m.y === 0) expect(k.seen).toBe(1);
        if (m.y < 0) expect(k.seen).toBeLessThan(1);
        expect(k.seen).toBeGreaterThan(0);
        expect(Math.sign(k.sx)).toBe(Math.sign(m.sx));
      });
      // one shadow at a time, the shape of the pigeon as it is seen, with the letter's exactly while a picture with the letter in its beak is seen
      const shapeAt = (t: number): string => {
        const seen = shadow.shapes.filter((shape) => {
          let on = 0;
          for (const [at, s] of shape.steps) if (at <= t) on = s;
          return on === 1;
        });
        expect(seen).toHaveLength(1);
        return `${seen[0]!.pose}${seen[0]!.letter ? '+letter' : ''}`;
      };
      const posedAt = (t: number): string => {
        let shape = '';
        for (const [at, pose, letter] of play.poses) {
          if (at > t) break;
          const held = letter && pose !== 'happy' && pose !== 'sleep' && pose !== 'peck';
          shape = `${pose === 'turn' || pose === 'peck' || pose === 'peck-2' ? pose : pose === 'front' || pose === 'hello' ? 'front' : 'perched'}${held ? '+letter' : ''}`;
        }
        return shape;
      };
      for (let t = 0; t <= 1; t += 0.01) expect(shapeAt(t)).toBe(posedAt(t));
      // a letter on the sill has its shadow fullest when it lies there, less while it is coming down
      shadow.letter.forEach((k, i) => {
        const l = play.letter[i]!;
        if (l.y === 0) expect(k.seen).toBe(l.seen);
        else if (l.seen === 0) expect(k.seen).toBe(0);
        else expect(k.seen).toBeLessThan(l.seen);
      });
    }
  });

  it('lays a flight’s shadow on the sill as the pigeon stands, and takes it away as it rises', () => {
    const keys = letterFlightShadow();
    expect(keys.map((k) => k.at)).toEqual(LETTER_FLIGHT.keys.map((k) => k.at));
    expect(keys[0]).toMatchObject({ x: 0, sx: 1, sy: 1, seen: 1 });
    // gone by the time it is through the window, where it is drawn behind the room
    for (const k of keys) if (k.at >= LETTER_FLIGHT.behindAt) expect(k.seen).toBe(0);
  });

  it('brings its beak down to the letter on the sill when it picks it up or lays it down', () => {
    // the tip of its beak as it pecks, and the middle of a letter held there, about its feet, in shares of its own square
    const share = (v: number): number => (v * LETTER_BIRD_FEET.scale) / 120;
    for (const play of [LETTER_PLAY.before, LETTER_PLAY.after, LETTER_PLAY.fetch, LETTER_PLAY.take]) {
      const [at] = play.poses.find(([, pose]) => pose === 'peck')!;
      // where it stands as it pecks: upright on its feet, the bow is all in the picture
      const where = [...play.moves].reverse().find((m) => m.at <= at)!;
      expect(where.tilt).toBe(0);
      expect(Math.abs(where.x + share(PIGEON_PECK.letter) - play.letterAt)).toBeLessThan(0.005);
      expect(Math.abs(where.y + share(PIGEON_PECK.beak[1]))).toBeLessThan(0.02);
    }
  });

  it('goes down to peck and comes up again through the pictures between, never jumping from upright to bowed', () => {
    const depth: Record<string, number> = { 'peck-1': 1, 'peck-2': 2, peck: 3 };
    for (const play of [...Object.values(LETTER_PLAY), ...Object.values(LETTER_PLAY_BESIDE)]) {
      play.poses.forEach(([, pose], i) => {
        const next = play.poses[i + 1]?.[1];
        if (next === undefined) return;
        const [a, b] = [depth[pose] ?? 0, depth[next] ?? 0];
        // one step down or up the bow at a time
        if (a || b) expect(Math.abs(a - b)).toBeLessThanOrEqual(1);
      });
    }
  });

  it('holds a letter only where it hangs clear of the sill', () => {
    // side on, the letter hangs straight down from the tip of its beak: wherever it is held, its foot is over the sill
    for (const pose of ['perched', 'blink', 'wave', 'bob', 'peck-1', 'peck-2', 'peck'] as const) {
      if (pigeonHolds(pose, true)) expect(pigeonBeakTip(pose)[1] + PIGEON_REACH.hang).toBeLessThanOrEqual(0.3);
    }
    // bowed all the way down, its beak is at the sill, so there it has let the letter go
    expect(pigeonHolds('peck', true)).toBe(false);
    expect(pigeonBeakTip('peck')).toEqual(PIGEON_PECK.beak);
  });
});

describe('the life round the window', () => {
  const open = { x0: LETTER_OPENING.x0 / 120, x1: LETTER_OPENING.x1 / 120, y0: LETTER_OPENING.y0 / 120, y1: LETTER_OPENING.y1 / 120 };

  it('draws every small thing that moves round the window as a valid picture', () => {
    for (const sprite of LETTER_SPRITES) checkSvg(letterSpriteSvg({ sprite, size: 120 }), 120);
    expect(() => letterSpriteSvg({ sprite: 'dragon' as never })).toThrow(RangeError);
  });

  it('stands two birds on the sill facing each other, between the frame and the pot, and moves yours aside about its feet', () => {
    const own = letterSillBox('own');
    const visitor = letterSillBox('visitor');
    // how far across its own square a pigeon reaches, as in the flight test above
    const reach = { x0: 0.24, x1: 0.88 };
    expect(own.left + own.size * reach.x0).toBeGreaterThan(10 / 120);
    // facing left, the visitor's tail is on the right: it ends before the pot
    expect(visitor.left + visitor.size * (1 - reach.x0)).toBeLessThan(84 / 120);
    // the two face each other with a clear space between their beaks, standing, pecking, or holding a letter
    const unit = (spot: LetterSpot): number => LETTER_BIRD_FEET.scale * LETTER_SILL_SPOTS[spot].share;
    const beak = { standing: PIGEON_REACH.beak, pecking: PIGEON_PECK.reach, letter: PIGEON_REACH.letter };
    const gap = (ownReach: number, visitorReach: number): number =>
      LETTER_SILL_SPOTS.visitor.x - visitorReach * unit('visitor') - (LETTER_SILL_SPOTS.own.x + ownReach * unit('own'));
    expect(gap(beak.standing, beak.standing)).toBeGreaterThan(8);
    expect(gap(beak.pecking, beak.pecking)).toBeGreaterThan(5);
    expect(gap(beak.standing, beak.letter)).toBeGreaterThan(3);
    // and neither turns round, or steps toward the other, while the two are there: the visitor turns round only to fly off, its letter in its beak
    for (const play of [...Object.values(LETTER_PLAY_BESIDE), LETTER_PLAY.fetch, LETTER_PLAY.take]) {
      const pickedUp = play.poses.find(([, , letter]) => letter)?.[0] ?? 1;
      for (const m of play.moves) {
        if (m.at <= pickedUp) expect(m.sx).toBeGreaterThan(0);
        expect(m.x).toBeLessThanOrEqual(0.012);
      }
    }
    expect(own.top + own.size * (LETTER_BIRD_FEET.y / 120)).toBeCloseTo(LETTER_SILL.y / 120, 6);
    const shift = letterSillShift('alone', 'own');
    const alone = letterSillBox('alone');
    // moved and shrunk about its feet, the bird lands exactly on the other spot's feet
    const feetX = alone.left + alone.size * (LETTER_BIRD_FEET.x / 120) + shift.x * alone.size;
    expect(feetX).toBeCloseTo(LETTER_SILL_SPOTS.own.x / 120, 6);
    expect(shift.scale * alone.size).toBeCloseTo(own.size, 6);
  });

  it('flies from every spot to the same place far off, wholly inside the window once it is behind the room', () => {
    const reach = { x0: 0.24, x1: 0.88, y0: 0.21, y1: 0.86 };
    for (const spot of Object.keys(LETTER_SILL_SPOTS) as LetterSpot[]) {
      const keys = letterFlightFrom(spot);
      const box = letterSillBox(spot);
      const [cx, cy] = [box.left + box.size / 2, box.top + box.size / 2];
      expect(keys[0]).toMatchObject({ at: 0, x: 0, y: 0, scale: 1 });
      const end = keys[keys.length - 1]!;
      expect(cx + end.x).toBeCloseTo(LETTER_FAR_OFF.x, 6);
      expect(cy + end.y).toBeCloseTo(LETTER_FAR_OFF.y, 6);
      for (const k of keys.filter((key) => key.at >= LETTER_FLIGHT.behindAt)) {
        const size = box.size * k.scale;
        const [left, top] = [cx + k.x - size / 2, cy + k.y - size / 2];
        for (const [r0, r1] of [[reach.x0, reach.x1], [1 - reach.x1, 1 - reach.x0]] as const) {
          expect(left + size * r0).toBeGreaterThan(open.x0);
          expect(left + size * r1).toBeLessThan(open.x1);
        }
        expect(top + size * reach.y0).toBeGreaterThan(open.y0);
        expect(top + size * reach.y1).toBeLessThan(open.y1);
      }
    }
  });

  it('keeps the birds out there circling inside the window, the first nearest where a called bird sets out', () => {
    for (const bird of LETTER_SKY) {
      expect(bird.keys[0]).toMatchObject({ at: 0 });
      expect(bird.keys[bird.keys.length - 1]!.at).toBe(1);
      // a round ends where it began, so it goes round without a jump
      expect(bird.keys[bird.keys.length - 1]!.x).toBeCloseTo(bird.keys[0]!.x, 6);
      for (const k of bird.keys) {
        expect(k.x - bird.size / 2).toBeGreaterThan(open.x0);
        expect(k.x + bird.size / 2).toBeLessThan(open.x1);
        expect(k.y - bird.size / 2).toBeGreaterThan(open.y0);
      }
    }
    const nearest = (b: (typeof LETTER_SKY)[number]): number => Math.min(...b.keys.map((k) => Math.hypot(k.x - LETTER_FAR_OFF.x, k.y - LETTER_FAR_OFF.y)));
    for (const other of LETTER_SKY.slice(1)) expect(nearest(LETTER_SKY[0]!)).toBeLessThanOrEqual(nearest(other));
  });

  it('carries the season’s things past the window at every hour, a few at a time, coming and going softly', () => {
    for (const season of TREE_SEASONS) {
      for (const sky of TREE_SKIES) {
        const drifts = letterDrifts(season, sky);
        expect(drifts.length).toBeGreaterThan(0);
        expect(drifts.length).toBeLessThanOrEqual(18);
        for (const d of drifts) {
          expect(LETTER_SPRITES).toContain(d.sprite);
          expect(d.keys[0]!.at).toBe(0);
          expect(d.keys[d.keys.length - 1]!.at).toBe(1);
          for (const k of d.keys) {
            expect(k.x).toBeGreaterThan(0);
            expect(k.x).toBeLessThan(1);
            expect(k.y).toBeGreaterThan(0);
            expect(k.y).toBeLessThan(1);
            expect(k.seen).toBeGreaterThanOrEqual(0);
            expect(k.seen).toBeLessThanOrEqual(1);
          }
        }
      }
    }
    const kinds = (season: (typeof TREE_SEASONS)[number], sky: (typeof TREE_SKIES)[number]): string[] => [...new Set(letterDrifts(season, sky).map((d) => d.sprite))].sort();
    expect(kinds('spring', 'day')).toEqual(['butterfly', 'petal']);
    expect(kinds('autumn', 'day')).toEqual(['leaf', 'leaf-red']);
    expect(kinds('winter', 'night')).toEqual(['snow', 'star']);
    expect(kinds('summer', 'night')).toEqual(['firefly', 'star']);
    // the same season and hour moves the same way every time
    expect(letterDrifts('spring', 'day')).toEqual(letterDrifts('spring', 'day'));
  });

  it('raises a few notes of birdsong from between the two birds, up from the sill and fading', () => {
    for (const note of LETTER_NOTES) {
      expect(note.sprite).toBe('note');
      const [first, last] = [note.keys[0]!, note.keys[note.keys.length - 1]!];
      expect(first.x).toBeGreaterThan(LETTER_SILL_SPOTS.own.x / 120);
      expect(first.x).toBeLessThan(LETTER_SILL_SPOTS.visitor.x / 120);
      expect(last.y).toBeLessThan(first.y);
      expect(last.seen).toBe(0);
    }
  });
});

describe('the tree through the seasons', () => {
  it('knows the season from the month, as the year goes in the north', () => {
    const at = (month: number): string => treeSeasonAt(new Date(2026, month - 1, 15));
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(at)).toEqual([
      'winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter',
    ]);
  });

  it('draws every kind at every grown stage in every season, and its scene, each a valid picture', () => {
    for (const season of TREE_SEASONS) {
      checkSvg(treeStudioSvg({ season, size: 120, title: 'A season' }), 120);
      for (const species of TREE_SPECIES) for (const stage of [0, 2, 4, 6] as const) checkSvg(treeSvg({ species, stage, season, size: 120, title: 'A tree' }), 120);
    }
  });

  it('turns a tree that loses its leaves with the seasons, and keeps an evergreen green until the snow', () => {
    const crown = (species: (typeof TREE_SPECIES)[number], season: (typeof TREE_SEASONS)[number]): string =>
      treeSvg({ species, stage: 6, season, part: 'plant', idPrefix: 'x' });
    const oak = TREE_SEASONS.map((season) => crown('beru', season));
    expect(new Set(oak).size).toBe(4);
    // the pine is the same tree in spring, summer and autumn, frosted only in winter
    expect(crown('kaj', 'spring')).toBe(crown('kaj', 'summer'));
    expect(crown('kaj', 'autumn')).toBe(crown('kaj', 'summer'));
    expect(crown('kaj', 'winter')).not.toBe(crown('kaj', 'summer'));
  });

  it('blows the season past every tree: blossom, green, orange, and snow even on one that has wilted', () => {
    expect(TREE_SEASONS.map((season) => treeSeasonAir('beru', 6, 'fresh', season)?.air)).toEqual(['petals', 'leaves', 'leaves', 'snow']);
    // a grown oak loses its own leaves; a pine in autumn has the wind's
    expect(treeSeasonAir('beru', 6, 'fresh', 'autumn')?.colours).not.toEqual(treeSeasonAir('kaj', 6, 'fresh', 'autumn')?.colours);
    expect(treeSeasonAir('beru', 6, 'wilting', 'summer')).toBeNull();
    expect(treeSeasonAir('beru', 6, 'withered', 'winter')?.air).toBe('snow');
    for (const species of TREE_SPECIES) for (const season of TREE_SEASONS) for (const c of treeSeasonAir(species, 4, 'fresh', season)!.colours) expect(c).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('stands a tree in a season on the floor, with its long shadow; without one it floats on its island as before', () => {
    const seasoned = treeSvg({ species: 'beru', stage: 6, season: 'summer', part: 'ground' });
    const before = treeSvg({ species: 'beru', stage: 6, part: 'ground' });
    expect(seasoned).toContain('linearGradient');
    expect(seasoned).not.toBe(before);
  });
});

/**
 * A letter paper sheet (letter-paper.ts) has its own size in page units rather than the 120 canvas, but keeps every
 * other rule: only what both renderers draw alike, a label, nothing outside the drawing, and no text, which the apps
 * set over it.
 */
describe('a letter’s paper', () => {
  const strokes: PaperStroke[] = DRAW_TOOLS.flatMap((tool, i) =>
    PAINTS.map((color, j) => ({ tool, color, width: tool === 'pen' ? 4 : tool === 'brush' ? 30 : 16, points: [40 + j * 60, 300 + i * 200, 80 + j * 60, 360 + i * 200, 60 + j * 60, 420 + i * 200] })),
  );

  function paperChecks(svg: string, viewBox: string): El {
    const root = parse(svg);
    expect(root.name).toBe('svg');
    expect(root.attrs.xmlns).toBe('http://www.w3.org/2000/svg');
    expect(root.attrs.viewBox).toBe(viewBox);
    expect(root.attrs.role).toBe('img');
    const title = root.children[0];
    expect(title?.name).toBe('title');
    expect(root.attrs['aria-labelledby']).toBe(title?.attrs.id);
    const ids = new Set<string>();
    walk(root, (e) => {
      expect(ALLOWED.has(e.name), e.name).toBe(true);
      for (const [k, v] of Object.entries(e.attrs)) {
        expect(k.startsWith('on') || /href$/i.test(k), k).toBe(false);
        if (k !== 'xmlns') expect(v, `${k} on <${e.name}>`).not.toMatch(/NaN|Infinity|undefined|null/);
      }
      if (e.attrs.id) {
        expect(ids.has(e.attrs.id)).toBe(false);
        ids.add(e.attrs.id);
      }
    });
    expect(svg.replace('xmlns="http://www.w3.org/2000/svg"', '')).not.toMatch(/https?:|\/\/|<image|<script|<style|<text|<use|<foreignObject|data:|javascript:/i);
    return root;
  }

  it('draws every style on every tone, with every tool and paint, as a sound picture with no text', () => {
    for (const style of PAPER_STYLES) {
      for (const tone of PAPER_TONES) {
        paperChecks(letterPaperSvg({ paper: { style, tone, ink: 'navy' }, strokes }), `0 0 ${PAPER_W} ${PAPER_H}`);
      }
    }
    // twice as long for a letter running onto a second page, and as small as a widget
    paperChecks(letterPaperSvg({ paper: { style: 'dotted', tone: 'night', ink: 'gold' }, length: PAPER_H * 2, strokes }), `0 0 ${PAPER_W} ${PAPER_H * 2}`);
    const small = paperChecks(letterPaperSvg({ paper: { style: 'lined', tone: 'kraft', ink: 'sepia' }, width: 338, height: 158 }), `0 0 ${PAPER_W} ${PAPER_H}`);
    expect([small.attrs.width, small.attrs.height]).toEqual(['338', '158']);
    // filling a shape other than its own, it keeps its top, where the writing starts
    expect(small.attrs.preserveAspectRatio).toBe('xMidYMin slice');
    const tall = parse(letterPaperSvg({ paper: { style: 'plain', tone: 'white', ink: 'navy' }, width: 500 }));
    expect([tall.attrs.width, tall.attrs.height, tall.attrs.preserveAspectRatio]).toEqual(['500', '707', undefined]);
  });

  it('is each paper’s own, in its own colours, and the same string every time', () => {
    const all = PAPER_STYLES.flatMap((style) => PAPER_TONES.map((tone) => letterPaperSvg({ paper: { style, tone, ink: 'navy' } })));
    expect(new Set(all).size).toBe(all.length);
    for (const tone of PAPER_TONES) {
      const c = paperColors({ style: 'margin', tone, ink: 'navy' });
      const svg = letterPaperSvg({ paper: { style: 'margin', tone, ink: 'navy' } });
      expect(svg).toContain(`fill="${c.sheet}"`);
      expect(svg).toContain(`stroke="${c.rule}"`);
      expect(svg).toContain(`stroke="${c.margin}"`);
    }
    const one = { paper: { style: 'grid', tone: 'sage', ink: 'forest' }, strokes } as const;
    expect(letterPaperSvg(one)).toBe(letterPaperSvg(one));
    expect(letterPaperSvg({ ...one, texture: false })).not.toBe(letterPaperSvg(one));
  });

  it('draws the lines on the writing’s lines, the margin where the writing starts, and nothing ruled on plain paper', () => {
    const lined = letterPaperSvg({ paper: { style: 'lined', tone: 'cream', ink: 'navy' }, texture: false });
    expect(lined).toContain('M0 150H1000M0 206H1000');
    expect(letterPaperSvg({ paper: { style: 'margin', tone: 'cream', ink: 'navy' } })).toContain('M140 0V1414');
    const plain = parse(letterPaperSvg({ paper: { style: 'plain', tone: 'cream', ink: 'navy' }, texture: false }));
    expect(plain.children.map((e) => e.name)).toEqual(['title', 'rect']);
  });

  it('lays the brush’s soft edge under it, the marker translucent, and the pencil and crayon grainy', () => {
    const svg = (tool: PaperStroke['tool']): string => letterPaperSvg({ paper: { style: 'plain', tone: 'cream', ink: 'navy' }, texture: false, strokes: [{ tool, color: 'sea', width: 20, points: [10, 10, 90, 90] }] });
    expect((svg('pen').match(/<path /g) ?? []).length).toBe(1);
    expect((svg('brush').match(/<path /g) ?? []).length).toBe(2);
    expect(svg('marker')).toContain('stroke-opacity="0.45"');
    // the pencil's grain and the crayon's two waxy passes are broken lines over a soft body
    expect((svg('pencil').match(/<path /g) ?? []).length).toBe(2);
    expect((svg('crayon').match(/stroke-dasharray=/g) ?? []).length).toBe(2);
  });

  it('sticks the stickers over the lines and the drawing, each placed by its centre, turn and width', () => {
    const paper = { style: 'lined', tone: 'cream', ink: 'navy' } as const;
    const stickers: PaperSticker[] = STICKERS.map((kind, i) => ({ kind, x: 100 + (i % 6) * 160, y: 200 + Math.floor(i / 6) * 220, size: 120, turn: (i % 5) * 9 - 18 }));
    const all = paperChecks(letterPaperSvg({ paper, strokes, stickers }), `0 0 ${PAPER_W} ${PAPER_H}`);
    // after the sheet, its lines and the drawing, so they lie on top
    const last = all.children[all.children.length - 1]!;
    expect(last.name).toBe('g');
    expect(last.attrs.transform).toBe(`translate(${stickers.at(-1)!.x} ${stickers.at(-1)!.y}) rotate(${stickers.at(-1)!.turn}) scale(1.2) translate(-50 -50)`);
    // two of a kind share one set of gradients, so the sheet still has no id twice
    const twice: PaperSticker[] = [
      { kind: 'heart', x: 300, y: 400, size: 170, turn: 12 },
      { kind: 'heart', x: 700, y: 900, size: 80, turn: -30 },
    ];
    const svg = paperChecks(letterPaperSvg({ paper, texture: false, stickers: twice }), `0 0 ${PAPER_W} ${PAPER_H}`);
    expect(svg.children.filter((e) => e.name === 'g').map((e) => e.attrs.transform)).toEqual([
      'translate(300 400) rotate(12) scale(1.7) translate(-50 -50)',
      'translate(700 900) rotate(-30) scale(0.8) translate(-50 -50)',
    ]);
    // one stuck on a post's picture is not on the paper
    const plain = letterPaperSvg({ paper, texture: false });
    expect(letterPaperSvg({ paper, texture: false, stickers: [{ ...twice[0]!, on: 0 }] })).toBe(plain);
  });

  it('refuses a sheet of no length or a size that is not one', () => {
    expect(() => letterPaperSvg({ paper: { style: 'plain', tone: 'cream', ink: 'navy' }, length: PAPER_H * 3 })).toThrow(RangeError);
    expect(() => letterPaperSvg({ paper: { style: 'plain', tone: 'cream', ink: 'navy' }, length: 0 })).toThrow(RangeError);
    expect(() => letterPaperSvg({ paper: { style: 'plain', tone: 'cream', ink: 'navy' }, width: -1 })).toThrow(RangeError);
  });
});

/** The word pictures (word-pictures.ts): one small painted thing per "pick the picture" word, legible on a 72–96 px card by day and evening. */
describe('the word pictures', () => {
  /** What hangs in the sky, and the parts of the body, float on the card; everything else stands on its patch of shade. */
  const ALOFT: readonly WordPictureId[] = ['sun', 'moon', 'star', 'cloud', 'rain', 'snow', 'plane', 'eye', 'hand', 'ear', 'nose', 'tooth', 'foot'];
  const both = WORD_PICTURE_IDS.flatMap((id) => [false, true].map((dark) => ({ id, dark })));

  it('draws every word, by day and by evening, labelled when named and hidden when not', () => {
    for (const { id, dark } of both) {
      checkSvg(wordPictureSvg({ id, dark, size: 96, title: WORD_PICTURES[id].en }), 96);
      const still = parse(wordPictureSvg({ id, dark }));
      expect(still.attrs.viewBox).toBe('0 0 120 120');
      expect(still.attrs['aria-hidden'], id).toBe('true');
      expect(still.attrs.focusable).toBe('false');
      expect(still.attrs.role).toBeUndefined();
      expect(still.children.some((e) => e.name === 'title')).toBe(false);
      walk(still, (e) => expect(ALLOWED.has(e.name), `${id}: <${e.name}>`).toBe(true));
    }
  });

  it('is the same picture every time, every word its own, and its own again by evening', () => {
    const first = WORD_PICTURE_IDS.map((id) => wordPictureSvg({ id }));
    wordPictureSvg({ id: 'cow', dark: true, size: 72 });
    expect(WORD_PICTURE_IDS.map((id) => wordPictureSvg({ id }))).toEqual(first);
    expect(new Set(first).size).toBe(WORD_PICTURE_IDS.length);
    for (const id of WORD_PICTURE_IDS) expect(wordPictureSvg({ id, dark: true }), id).not.toBe(wordPictureSvg({ id }));
  });

  it('keeps every picture light enough to put four on a card row: under 4 KB and 90 elements', () => {
    for (const { id, dark } of both) {
      const svg = wordPictureSvg({ id, dark, size: 96, title: WORD_PICTURES[id].en });
      expect(svg.length, id).toBeLessThan(4 * 1024);
      expect(elements(svg), id).toBeLessThan(90);
    }
  });

  it('paints flat in the valley’s hand: no gradient, blur, mask or clip, every colour a plain one, and no outline of another colour', () => {
    for (const { id, dark } of both) {
      const svg = wordPictureSvg({ id, dark });
      expect(svg, id).not.toMatch(/Gradient|filter|mask|clip-path|clipPath|url\(/);
      walk(parse(svg), (e) => {
        for (const k of ['fill', 'stroke'] as const) {
          const v = e.attrs[k];
          if (v !== undefined) expect(v, `${id} ${k}`).toMatch(/^(#[0-9a-f]{6}|none)$/);
        }
        // a line is a thing that is a line; a filled shape only ever wears a line of its own colour, to soften its corners
        if (e.attrs.stroke && e.attrs.fill && e.attrs.fill !== 'none') expect(e.attrs.stroke, id).toBe(e.attrs.fill);
      });
    }
  });

  it('stands each thing on a soft patch of shade on a clear ground, and floats what hangs in the sky', () => {
    for (const { id, dark } of both) {
      const first = parse(wordPictureSvg({ id, dark })).children[0]!;
      const grounded = first.attrs['fill-opacity'] !== undefined && /^M[\d.]+ (9\d|10\d)(\.\d)?a/.test(first.attrs.d ?? '');
      expect(grounded, `${id} ${dark ? 'by evening' : 'by day'}`).toBe(!ALOFT.includes(id));
    }
    // nothing paints the card: no shape starts in the canvas’s corner
    for (const id of WORD_PICTURE_IDS) expect(wordPictureSvg({ id }), id).not.toMatch(/d="M0 0/);
  });

  it('keeps fire warm by evening, and lifts what is dark so it still shows on a dark card', () => {
    const luma = (hex: string): number => {
      const v = parseInt(hex.slice(1), 16);
      return (0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255;
    };
    for (const id of ['goat', 'phone', 'ewe'] as const) {
      const fills = [...wordPictureSvg({ id, dark: true }).matchAll(/fill="(#[0-9a-f]{6})"/g)].map((m) => m[1]!);
      expect(Math.min(...fills.map(luma)), id).toBeGreaterThan(0.25);
    }
    for (const flame of [VALLEY.fire, VALLEY.fireCore]) expect(wordPictureSvg({ id: 'fire', dark: true })).toContain(`fill="${warm(flame, true)}"`);
  });

  it('labels itself when named, escapes the name, and uses a caller’s prefix', () => {
    const named = wordPictureSvg({ id: 'apple', title: 'sêv & <sêv>' });
    expect(named).toContain('role="img"');
    expect(named).toContain('<title id="');
    expect(named).toContain('sêv &amp; &lt;sêv&gt;');
    expect(wordPictureSvg({ id: 'apple', title: 'sêv', idPrefix: 'card3' })).toContain('aria-labelledby="card3t"');
    const ids = new Set(WORD_PICTURE_IDS.map((id) => /id="([^"]+)"/.exec(wordPictureSvg({ id, title: id }))![1]));
    expect(ids.size).toBe(WORD_PICTURE_IDS.length);
    expect(wordPictureSvg({ id: 'cat', size: 72 })).toContain('width="72" height="72"');
  });

  it('refuses a word it has no picture for, a size that is not one, or a prefix that is not an identifier', () => {
    expect(() => wordPictureSvg({ id: 'banana' as WordPictureId })).toThrow(RangeError);
    expect(() => wordPictureSvg({ id: 'toString' as WordPictureId })).toThrow(RangeError);
    for (const size of [0, -4, Number.NaN, Number.POSITIVE_INFINITY]) expect(() => wordPictureSvg({ id: 'apple', size })).toThrow(RangeError);
    expect(() => wordPictureSvg({ id: 'apple', idPrefix: '1 bad' })).toThrow(RangeError);
  });

  it('names its words in Hawar Kurmancî, lowercase and each once, with the English beside each', () => {
    expect(WORD_PICTURE_IDS).toEqual(Object.keys(WORD_PICTURES));
    expect(WORD_PICTURE_IDS.length).toBe(103);
    const hawar = /^[abcçdeêfghiîjklmnopqrsştuûvwxyz]+$/u;
    for (const id of WORD_PICTURE_IDS) {
      const { ku, en } = WORD_PICTURES[id];
      expect(id).toMatch(/^[a-z]+$/);
      expect(ku, id).toMatch(hawar);
      expect(ku.normalize('NFC'), id).toBe(ku);
      expect(en, id).toMatch(/^[a-z]+( [a-z]+)*$/);
    }
    expect(new Set(WORD_PICTURE_IDS.map((id) => WORD_PICTURES[id].ku)).size).toBe(WORD_PICTURE_IDS.length);
    expect(new Set(WORD_PICTURE_IDS.map((id) => WORD_PICTURES[id].en)).size).toBe(WORD_PICTURE_IDS.length);
    // a car is the Kurmancî trimbêl, not the borrowed erebe
    expect(WORD_PICTURES.car.ku).toBe('trimbêl');
    // the second set, for the later chapters, follows the first eighty in order
    expect(WORD_PICTURE_IDS.slice(80)).toEqual([
      'tractor', 'train', 'plane', 'taxi', 'bicycle', 'ticket', 'wolf', 'bear', 'fox', 'deer', 'gazelle', 'snake', 'kid', 'tent', 'hand', 'ear', 'nose', 'tooth', 'foot',
      'medicine', 'drum', 'wheat', 'corn',
    ]);
    expect(WORD_PICTURES.ewe).toEqual({ ku: 'mih', en: 'sheep' });
    expect(WORD_PICTURES.tenur.ku).toBe('tenûr');
    // the apps and the server read the catalogue from the package itself
    expect(SHARED_WORD_PICTURES).toBe(WORD_PICTURES);
    expect(sharedWordPictureSvg).toBe(wordPictureSvg);
  });
});

/** Detektîf's animal and thing suspects (suspects.ts): word pictures, those animals in a story's coat, the book's animals, and a few for the cases. */
describe('the suspect pictures', () => {
  const both = DETECTIVE_SUSPECT_ICONS.flatMap((icon) => [false, true].map((dark) => ({ icon, dark })));

  it('draws every suspect, by day and by evening, labelled when named and hidden when not', () => {
    for (const { icon, dark } of both) {
      checkSvg(detectiveSuspectSvg({ icon, dark, size: 72, title: icon }), 72);
      const still = parse(detectiveSuspectSvg({ icon, dark }));
      expect(still.attrs.viewBox, icon).toBe('0 0 120 120');
      expect(still.attrs['aria-hidden'], icon).toBe('true');
      expect(still.attrs.role, icon).toBeUndefined();
      walk(still, (e) => expect(ALLOWED.has(e.name), `${icon}: <${e.name}>`).toBe(true));
    }
  });

  it('is the same picture every time, every suspect its own, and its own again by evening', () => {
    const first = DETECTIVE_SUSPECT_ICONS.map((icon) => detectiveSuspectSvg({ icon }));
    expect(DETECTIVE_SUSPECT_ICONS.map((icon) => detectiveSuspectSvg({ icon }))).toEqual(first);
    expect(new Set(first).size).toBe(DETECTIVE_SUSPECT_ICONS.length);
    for (const icon of DETECTIVE_SUSPECT_ICONS) expect(detectiveSuspectSvg({ icon, dark: true }), icon).not.toBe(detectiveSuspectSvg({ icon }));
  });

  it('paints flat and light, as the word pictures do', () => {
    for (const { icon, dark } of both) {
      const svg = detectiveSuspectSvg({ icon, dark, size: 72, title: icon });
      expect(svg, icon).not.toMatch(/Gradient|filter|mask|clip-path|clipPath|url\(/);
      expect(svg.length, icon).toBeLessThan(4 * 1024);
      expect(elements(svg), icon).toBeLessThan(90);
      walk(parse(svg), (e) => {
        for (const k of ['fill', 'stroke'] as const) {
          const v = e.attrs[k];
          if (v !== undefined) expect(v, `${icon} ${k}`).toMatch(/^(#[0-9a-f]{6}|none)$/);
        }
      });
    }
  });

  it('draws a story’s coat on the catalogue’s own animal, so the colour is what changes', () => {
    const shapes = (icon: DetectiveSuspectIcon): string[] => [...detectiveSuspectSvg({ icon }).matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]!);
    const fills = (icon: DetectiveSuspectIcon): Set<string> => new Set([...detectiveSuspectSvg({ icon }).matchAll(/fill="(#[0-9a-f]{6})"/g)].map((m) => m[1]!));
    for (const [coat, own] of [['black-dog', 'dog'], ['black-cow', 'cow'], ['golden-snake', 'snake'], ['pigeon', 'bird']] as const) {
      const drawn = new Set(shapes(coat));
      // The pigeon trades the sparrow's pale wing line for two dark bars; every other shape is the catalogue's.
      expect(shapes(own).filter((d) => !drawn.has(d)).length, coat).toBeLessThanOrEqual(coat === 'pigeon' ? 1 : 0);
      expect([...fills(coat)].filter((c) => !fills(own).has(c)).length, coat).toBeGreaterThan(1);
    }
    for (const dark of [false, true]) {
      expect(detectiveSuspectSvg({ icon: 'dog', dark }), 'the catalogue’s dog').toBe(wordPictureSvg({ id: 'dog', dark }));
      expect(detectiveSuspectSvg({ icon: 'snake', dark }), 'the catalogue’s snake').toBe(wordPictureSvg({ id: 'snake', dark }));
    }
  });

  it('refuses a suspect it has no picture for, or a size that is not one', () => {
    expect(() => detectiveSuspectSvg({ icon: 'dragon' as DetectiveSuspectIcon })).toThrow(RangeError);
    expect(() => detectiveSuspectSvg({ icon: 'toString' as DetectiveSuspectIcon })).toThrow(RangeError);
    for (const size of [0, -4, Number.NaN]) expect(() => detectiveSuspectSvg({ icon: 'bees', size })).toThrow(RangeError);
  });

  it('draws a stranger in a coat of their own, flat, the same every time, holding a blank name card', () => {
    const seeds = ['ferhad', 'dapir', 'kawa', 'bisar', 'ajovan', 'baran', 'zelal', 'roj'];
    for (const seed of seeds) {
      checkSvg(detectiveStrangerSvg({ seed, size: 72, title: seed }), 72);
      const svg = detectiveStrangerSvg({ seed });
      expect(svg, seed).toBe(detectiveStrangerSvg({ seed }));
      expect(parse(svg).attrs['aria-hidden'], seed).toBe('true');
      expect(svg, seed).not.toMatch(/Gradient|filter|mask|clip-path|clipPath|url\(/);
      expect(svg.length, seed).toBeLessThan(2 * 1024);
      walk(parse(svg), (e) => {
        for (const k of ['fill', 'stroke'] as const) {
          const v = e.attrs[k];
          if (v !== undefined) expect(v, `${seed} ${k}`).toMatch(/^(#[0-9a-f]{6}|none)$/);
        }
      });
    }
    // strangers on one board are told apart by more than their initial
    expect(new Set(seeds.map((seed) => detectiveStrangerSvg({ seed }))).size).toBeGreaterThan(4);
    for (const size of [0, -4, Number.NaN]) expect(() => detectiveStrangerSvg({ seed: 'x', size })).toThrow(RangeError);
  });
});

describe('gameEmblemNamed', () => {
  it('finds a game’s cover from the name a profile’s games list gives it', () => {
    expect(gameEmblemNamed(GAME_NAMES.peyvok)).toBe('peyvok');
    expect(gameEmblemNamed(GAME_NAMES['wordle-battle'])).toBe('peyvok');
    expect(gameEmblemNamed(GAME_NAMES['rhyme-match'])).toBe('rhyme');
    expect(gameEmblemNamed(GAME_NAMES['who-am-i'])).toBe('who-am-i');
  });

  it('has none for a name it does not know', () => {
    expect(gameEmblemNamed('Something else')).toBeNull();
  });
});

describe('the dictionary’s picture', () => {
  it('is a valid drawing in both schemes, the same on every machine, with its tiles and without', () => {
    for (const dark of [false, true]) {
      const svg = dictionarySvg({ size: 240, dark, title: 'A dictionary' });
      checkSvg(svg, 240);
      expect(dictionarySvg({ size: 240, dark, title: 'A dictionary' })).toBe(svg);
      checkSvg(dictionaryStillSvg({ size: 240, dark, title: 'A dictionary' }), 240);
      // light enough to draw every time the page opens
      expect(svg.length).toBeLessThan(12_000);
    }
    expect(dictionarySvg({ dark: true })).not.toBe(dictionarySvg());
  });

  it('lifts the five letters Kurmancî adds to the Latin alphabet off the pages, each tile its own markup', () => {
    const tiles = dictionaryTiles();
    expect(new Set(tiles.map((t) => t.ch))).toEqual(new Set(['Ç', 'Ê', 'Î', 'Ş', 'Û']));
    const whole = dictionarySvg();
    const still = dictionaryStillSvg();
    for (const t of tiles) {
      const tile = dictionaryTileSvg(t);
      expect(whole).toContain(tile);
      expect(still).not.toContain(tile);
      // inside the picture, clear of its edges
      expect(t.at[0]).toBeGreaterThan(DICTIONARY_TILE);
      expect(t.at[0]).toBeLessThan(120 - DICTIONARY_TILE);
      expect(t.at[1]).toBeGreaterThan(DICTIONARY_TILE);
    }
  });

  it('keeps its ids its own, so two on one page do not collide', () => {
    const a = checkSvg(dictionarySvg({ idPrefix: 'a', title: 'A dictionary' }), 240);
    for (const id of checkSvg(dictionarySvg({ idPrefix: 'b', title: 'A dictionary' }), 240)) expect(a.has(id)).toBe(false);
    expect(() => dictionarySvg({ size: -1 })).toThrow(RangeError);
  });
});
