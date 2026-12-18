/**
 * The art carries no sparkles: no four-pointed star glinting over a coin, a heart, a gift, a cover or a sign. Shine is
 * painted as light on the thing itself (a gloss, a lit edge, a soft round bloom). The stickers keep theirs: a sparkle
 * is one of the stickers a person may choose.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { companionSvg } from '../characters/companion.js';
import { GIFT_TIERS } from '../gifts.js';
import { LEAGUE_TIERS } from '../leagues.js';
import { BADGE_KEYS } from './keys.js';
import { badgeSvg } from './badges.js';
import { CHEST_TINTS, chestDrawing, type ChestTier } from './chest.js';
import { coinSvg, gemSvg } from './currency.js';
import { dictionarySvg } from './dictionary.js';
import { EMAIL_PICTURES, emailPictureStill, emailPictureSvg } from './email.js';
import { GAME_EMBLEMS, gameEmblemLayers, gameEmblemSvg } from './games.js';
import { GIFT_ART_IDS, giftArtSvg, giftLoopParts } from './gift-art.js';
import { giftBoxDrawing } from './gift-box.js';
import { giftSendTrail } from './gift-send.js';
import { GIVER_SEAL_LEVELS, giverSealSvg } from './giver-seal.js';
import { lessonHeartDrawing } from './hearts.js';
import { IMPOSTOR_EMBLEMS_DRAWN, IMPOSTOR_WAYS_DRAWN, impostorEmblemSvg, impostorWaySvg } from './impostor.js';
import { leagueEmblemSvg } from './leagues.js';
import { LETTER_SPRITES, letterSpriteSvg } from './letter-sky.js';
import { pathChestSvg, pathCoinSvg } from './path-land.js';
import { PIGEON_KINDS, pigeon } from './pigeon.js';
import { PLUS_GIFT_TERMS, plusGiftLoopParts, plusGiftSvg } from './plus-gift.js';
import { plusHeroFigure, plusHeroSky } from './plus-hero.js';
import { plusUnwrapDrawing } from './plus-unwrap.js';
import { POST_WAYS, postWaySvg } from './post-ways.js';
import { Drawing, type Pt } from './svg.js';
import { treeSvg } from './trees.js';
import { vaultDoorDrawing } from './vault-door.js';

interface Seg {
  kind: 'L' | 'Q' | 'C' | 'A';
  ctrl: Pt[];
  end: Pt;
}
interface Sub {
  start: Pt;
  segs: Seg[];
}

/** A path's `d` as its subpaths, every point made absolute. */
function subpaths(d: string): Sub[] {
  const tokens = d.match(/[MmLlHhVvQqTtCcSsAaZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? [];
  const subs: Sub[] = [];
  let [i, cmd, cur, start] = [0, '', [0, 0] as Pt, [0, 0] as Pt];
  let sub: Sub | null = null;
  const num = (): number => Number(tokens[i++]);
  while (i < tokens.length) {
    if (/^[A-Za-z]$/.test(tokens[i]!)) cmd = tokens[i++]!;
    const rel = cmd === cmd.toLowerCase();
    const up = cmd.toUpperCase();
    const pt = (): Pt => {
      const [x, y] = [num(), num()];
      return rel ? [cur[0] + x, cur[1] + y] : [x, y];
    };
    if (up === 'Z') {
      if (sub) subs.push(sub);
      [sub, cur] = [null, start];
      continue;
    }
    if (up === 'M') {
      if (sub) subs.push(sub);
      cur = start = pt();
      sub = { start, segs: [] };
      cmd = rel ? 'l' : 'L';
      continue;
    }
    sub ??= { start: cur, segs: [] };
    let seg: Seg;
    if (up === 'L' || up === 'T') seg = { kind: 'L', ctrl: [], end: pt() };
    else if (up === 'H') seg = { kind: 'L', ctrl: [], end: [num() + (rel ? cur[0] : 0), cur[1]] };
    else if (up === 'V') seg = { kind: 'L', ctrl: [], end: [cur[0], num() + (rel ? cur[1] : 0)] };
    else if (up === 'Q' || up === 'S') seg = { kind: 'Q', ctrl: [pt()], end: pt() };
    else if (up === 'C') seg = { kind: 'C', ctrl: [pt(), pt()], end: pt() };
    else if (up === 'A') {
      i += 5;
      seg = { kind: 'A', ctrl: [], end: pt() };
    } else {
      i++;
      continue;
    }
    sub.segs.push(seg);
    cur = seg.end;
  }
  if (sub) subs.push(sub);
  return subs;
}

const dist = (a: Pt, b: Pt): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const mean = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;
const centre = (pts: readonly Pt[]): Pt => [mean(pts.map((p) => p[0])), mean(pts.map((p) => p[1]))];

/** A subpath's segments without a closing line back to its start, so a shape reads the same however it was closed. */
function segsOf(sub: Sub): Seg[] {
  const last = sub.segs[sub.segs.length - 1];
  return last && last.kind === 'L' && dist(last.end, sub.start) < 1e-6 ? sub.segs.slice(0, -1) : sub.segs;
}

/** Four curves from tip to tip, each pulled in toward the middle: the drawn sparkle. */
function curvedStar(sub: Sub): boolean {
  const segs = segsOf(sub);
  if (segs.length !== 4 || !segs.every((g) => g.kind === 'Q' || g.kind === 'C')) return false;
  const tips = segs.map((g) => g.end);
  const c = centre(tips);
  const r = mean(tips.map((p) => dist(p, c)));
  if (r <= 0 || tips.some((p) => Math.abs(dist(p, c) - r) > r * 0.2)) return false;
  return segs.every((g) => g.ctrl.every((p) => dist(p, c) < r * 0.6));
}

/** Eight corners, four far and four near, a quarter turn apart, with thin arms: the cut-out sparkle. */
function polygonStar(sub: Sub): boolean {
  const segs = segsOf(sub);
  const pts = [sub.start, ...segs.map((g) => g.end)];
  if (pts.length !== 8 || !segs.every((g) => g.kind === 'L')) return false;
  const c = centre(pts);
  const rs = pts.map((p) => dist(p, c));
  const [a, b] = [mean(rs.filter((_, k) => k % 2 === 0)), mean(rs.filter((_, k) => k % 2 === 1))];
  const [outer, inner] = a > b ? [a, b] : [b, a];
  const far = (k: number): boolean => (k % 2 === 0) === a > b;
  if (!rs.every((v, k) => Math.abs(v - (far(k) ? outer : inner)) < outer * 0.06)) return false;
  const tips = pts.filter((_, k) => far(k)).map((p) => (Math.atan2(p[1] - c[1], p[0] - c[0]) * 180) / Math.PI);
  return inner < outer * 0.4 && tips.every((t, k) => Math.abs(((tips[(k + 1) % 4]! - t + 360) % 360) - 90) < 8);
}

/** A thin pointed stroke, out along one curve and back along another: its middle, length and heading. */
function stroke(sub: Sub): { mid: Pt; len: number; deg: number } | null {
  const segs = segsOf(sub);
  if (segs.length !== 2 || !segs.every((g) => g.kind === 'Q')) return null;
  const [a, b] = [sub.start, segs[0]!.end];
  const len = dist(a, b);
  if (len <= 0 || dist(segs[1]!.end, a) > len * 0.01) return null;
  const wide = Math.max(...segs.map((g) => Math.abs((b[0] - a[0]) * (g.ctrl[0]![1] - a[1]) - (b[1] - a[1]) * (g.ctrl[0]![0] - a[0])) / len));
  return len < wide * 2.5 ? null : { mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], len, deg: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI };
}

/** Two strokes of about one length crossed square at the same middle: the brushed sparkle. */
function crossedStrokes(subs: readonly Sub[]): boolean {
  const strokes = subs.map(stroke).filter((s): s is NonNullable<ReturnType<typeof stroke>> => s !== null);
  return strokes.some((u, p) =>
    strokes.slice(p + 1).some((v) => {
      const square = Math.abs(((((u.deg - v.deg) % 180) + 180) % 180) - 90) < 3;
      return square && dist(u.mid, v.mid) < Math.min(u.len, v.len) * 0.06 && Math.max(u.len, v.len) < Math.min(u.len, v.len) * 1.6;
    }),
  );
}

/** Every path in a picture that draws a four-pointed star, by the start of its data. */
function sparklesIn(svg: string): string[] {
  const found: string[] = [];
  for (const [, d] of svg.matchAll(/\sd="([^"]+)"/g)) {
    const subs = subpaths(d!);
    if (subs.some((u) => curvedStar(u) || polygonStar(u)) || crossedStrokes(subs)) found.push(d!.slice(0, 60));
  }
  return found;
}

/** Every string anywhere in a drawing's result: its markup, its layers' markup and its parts'. */
function markupOf(x: unknown, acc: string[] = []): string[] {
  if (typeof x === 'string') acc.push(x);
  else if (Array.isArray(x)) for (const v of x) markupOf(v, acc);
  else if (x && typeof x === 'object') for (const v of Object.values(x)) markupOf(v, acc);
  return acc;
}

type Picture = readonly [name: string, draw: () => unknown];
const pic = (name: string, draw: () => unknown): Picture => [name, draw];

const expectNoSparkles = (pictures: readonly Picture[]): void => {
  for (const [name, draw] of pictures) expect(markupOf(draw()).flatMap(sparklesIn), name).toEqual([]);
};

const ART = dirname(fileURLToPath(import.meta.url));

describe('Hevalo’s art without sparkles', () => {
  it('catches a sparkle when one is there, and leaves round light, a lozenge and a fat four-petalled clove alone', () => {
    const svg = (d: string): string => `<path d="${d}"/>`;
    expect(sparklesIn(svg('M10 0Q12 8 20 10Q12 12 10 20Q8 12 0 10Q8 8 10 0Z'))).toHaveLength(1);
    expect(sparklesIn(svg('M10 0C11 6 14 9 20 10C14 11 11 14 10 20C9 14 6 11 0 10C6 9 9 6 10 0Z'))).toHaveLength(1);
    expect(sparklesIn(svg('M60 8L66 54L112 60L66 66L60 112L54 66L8 60L54 54Z'))).toHaveLength(1);
    expect(sparklesIn(svg('M5 10q2 1 10 0q-8 -1 -10 0ZM10 5q-1 2 0 10q1 -8 0 -10Z'))).toHaveLength(1);
    expect(sparklesIn(svg('M0 10a10 10 0 1 0 20 0a10 10 0 1 0 -20 0Z'))).toEqual([]);
    expect(sparklesIn(svg('M10 0L20 10L10 20L0 10Z'))).toEqual([]);
    expect(sparklesIn(svg('M5 10q2 1 10 0q-8 -1 -10 0Z'))).toEqual([]);
    expect(sparklesIn(svg('M10 0L13.7 6.3L20 10L13.7 13.7L10 20L6.3 13.7L0 10L6.3 6.3Z'))).toEqual([]);
  });

  it('keeps no sparkle or glint painter in the art’s sources, the stickers aside', () => {
    const sources = [ART, join(ART, '../characters')].flatMap((dir) =>
      readdirSync(dir)
        .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts') && f !== 'stickers.ts')
        .map((f) => join(dir, f)),
    );
    expect(sources.length).toBeGreaterThan(50);
    const painters = sources.filter((f) => /\b(?:sparkle|glint)\s*\(/.test(readFileSync(f, 'utf8')));
    expect(painters).toEqual([]);
  });

  it('draws none over the coins, the hearts, the chests and the vault', () => {
    expectNoSparkles([
      ...[32, 96, 256].flatMap((size) => [
        pic(`coin ${size}`, () => coinSvg({ size })),
        pic(`gem ${size}`, () => gemSvg({ size })),
        pic(`road coin ${size}`, () => pathCoinSvg({ size })),
        pic(`heart ${size}`, () => lessonHeartDrawing({ size })),
      ]),
      pic('road chest, open', () => pathChestSvg({ open: true })),
      ...(Object.keys(CHEST_TINTS) as ChestTier[]).map((tier) => pic(`chest ${tier}`, () => chestDrawing(tier, { size: 200 }))),
      pic('vault door', () => vaultDoorDrawing()),
    ]);
  });

  it('draws none over the gifts, their boxes, their rounds or Hevalo+', () => {
    expectNoSparkles([
      ...GIFT_TIERS.map((tier) => pic(`gift box ${tier}`, () => giftBoxDrawing(tier, { size: 200 }))),
      pic('a sent gift’s trail', () => giftSendTrail()),
      ...GIFT_ART_IDS.map((id) => pic(`gift ${id}`, () => [giftArtSvg({ id, size: 120 }), giftLoopParts(id)])),
      ...PLUS_GIFT_TERMS.map((term) => pic(`Hevalo+ ${term}`, () => [plusGiftSvg({ term }), plusGiftLoopParts(term), plusUnwrapDrawing(term)])),
      pic('the Hevalo+ page', () => [plusHeroSky(), plusHeroSky({ dark: true }), plusHeroFigure()]),
    ]);
  });

  it('draws none on the covers, the emails, the pigeons, the companion’s signs or the emblems', () => {
    const perched = (kind: string): unknown => {
      const dr = new Drawing('p');
      pigeon(dr, kind);
      return dr.parts();
    };
    expectNoSparkles([
      ...GAME_EMBLEMS.map((game) => pic(`game ${game}`, () => [gameEmblemSvg({ game }), gameEmblemLayers({ game })])),
      ...IMPOSTOR_EMBLEMS_DRAWN.map((emblem) => pic(`impostor ${emblem}`, () => impostorEmblemSvg({ emblem }))),
      ...IMPOSTOR_WAYS_DRAWN.map((way) => pic(`impostor way ${way}`, () => impostorWaySvg({ way }))),
      ...EMAIL_PICTURES.map((picture) => pic(`email ${picture}`, () => [0, 0.3, 0.6, emailPictureStill(picture)].map((at) => emailPictureSvg({ picture, at })))),
      ...Object.keys(PIGEON_KINDS).map((kind) => pic(`pigeon ${kind}`, () => perched(kind))),
      pic('companion', () => companionSvg({ prefix: 'c' })),
      ...LEAGUE_TIERS.flatMap((tier) => [40, 256].map((size) => pic(`league ${tier} ${size}`, () => leagueEmblemSvg({ tier, size })))),
      ...BADGE_KEYS.map((key) => pic(`badge ${key}`, () => badgeSvg({ key, size: 256 }))),
      ...GIVER_SEAL_LEVELS.map((level) => pic(`giver seal ${level}`, () => giverSealSvg({ level, size: 200 }))),
      ...LETTER_SPRITES.map((sprite) => pic(`letter sky ${sprite}`, () => letterSpriteSvg({ sprite }))),
      ...POST_WAYS.map((way) => pic(`post way ${way}`, () => postWaySvg({ way }))),
      pic('dictionary', () => dictionarySvg()),
      ...([3, 4, 5, 6] as const).map((stage) => pic(`night tree ${stage}`, () => treeSvg({ species: 'sev', stage }))),
    ]);
  });
});
