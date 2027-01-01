import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { CHARACTER_IDS, CHARACTER_PAINTED, EYE_STATES, MOUTH_SHAPES, characterArt, type CharacterPart } from '../characters/index.js';
import { EXERCISE_COVERS, GAME_EMBLEMS, GAME_EMBLEM_OPEN, gameEmblemLayers } from './games.js';
import { LETTER_BIRD_PAINTED, letterBirdSvg, letterShadowSvg } from './letters.js';
import {
  PATH_CHEST_PAINTED, PATH_CHEST_PARTS, PATH_MILESTONE_ART, PATH_MILESTONE_PAINTED, PATH_STOP_ART, PATH_STOP_LOOKS, PATH_STOP_PAINTED, pathChestSvg, pathMilestoneSvg, pathStopSvg,
} from './path-land.js';
import { PIGEON_POSES } from './pigeon.js';

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where `drawings` leave any colour at all, each `frame` large in its own units, and drawn with `scale` dots to a unit. */
async function paintedIn(drawings: readonly string[], frame: Box, scale: number): Promise<Box> {
  const [width, height] = [Math.round(frame.w * scale), Math.round(frame.h * scale)];
  let [x0, y0, x1, y1] = [width, height, 0, 0];
  for (const inner of drawings) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${frame.x} ${frame.y} ${frame.w} ${frame.h}">${inner}</svg>`;
    const dots = await sharp(Buffer.from(svg)).ensureAlpha().extractChannel(3).raw().toBuffer();
    for (let i = 0; i < dots.length; i += 1) {
      if (dots[i]! < 3) continue;
      const [x, y] = [i % width, Math.floor(i / width)];
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x + 1);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y + 1);
    }
  }
  return { x: frame.x + x0 / scale, y: frame.y + y0 / scale, w: (x1 - x0) / scale, h: (y1 - y0) / scale };
}

/** Everything painted lies in the box, give or take the dot an edge is smoothed over, and the box is not much larger than it. */
function holds(box: Box, painted: Box, dot: number, slack: number, what: string): void {
  expect(painted.x, `${what}: left`).toBeGreaterThanOrEqual(box.x - dot);
  expect(painted.y, `${what}: top`).toBeGreaterThanOrEqual(box.y - dot);
  expect(painted.x + painted.w, `${what}: right`).toBeLessThanOrEqual(box.x + box.w + dot);
  expect(painted.y + painted.h, `${what}: foot`).toBeLessThanOrEqual(box.y + box.h + dot);
  expect(box.w - painted.w, `${what}: as wide as it needs`).toBeLessThanOrEqual(slack);
  expect(box.h - painted.h, `${what}: as tall as it needs`).toBeLessThanOrEqual(slack);
}

const inside = (svg: string): string => svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
const both = [false, true];

describe('the boxes a phone keeps drawings in', () => {
  for (const id of CHARACTER_IDS) {
    it(`hold every part of ${id} in every state`, async () => {
      const art = characterArt(id);
      const rig = art.rig;
      const parts: Partial<Record<CharacterPart, string[]>> = {
        body: [art.body, art.neck?.body ?? ''],
        head: [art.head, art.brows?.bare ?? ''],
        eyes: [...EYE_STATES.map((state) => art.eyes[state] ?? ''), rig?.look.whites ?? '', rig?.look.half ?? ''],
        brows: Object.values(art.brows?.states ?? {}),
        cheeks: [art.cheeks?.blush ?? ''],
        hair: [art.hair?.art ?? ''],
        mouth: MOUTH_SHAPES.map((shape) => art.mouths[shape]),
        overlay: [art.overlay, art.moustache?.body ?? '', art.moustache?.end.art ?? ''],
        ...(rig ? { face: [rig.face], crown: [rig.crown], earLeft: [rig.ears.left.art], earRight: [rig.ears.right.art], pupilLeft: [rig.look.left.art], pupilRight: [rig.look.right.art] } : {}),
      };
      const scale = 500 / art.viewBox.h;
      for (const [part, drawings] of Object.entries(parts) as [CharacterPart, string[]][]) {
        const drawn = drawings.filter(Boolean);
        const box = CHARACTER_PAINTED[id][part];
        expect(Boolean(box), `${part} has a box where it is drawn`).toBe(drawn.length > 0);
        if (box) holds(box, await paintedIn(drawn, art.viewBox, scale), 1.5 / scale, art.viewBox.h * 0.03, `${id} ${part}`);
      }
    }, 30_000);
  }

  it('hold every part of a game’s cover, drawn past its square as on the game’s own page', async () => {
    const bleed = 60 * (GAME_EMBLEM_OPEN - 1);
    const frame = { x: -bleed, y: -bleed, w: 120 + 2 * bleed, h: 120 + 2 * bleed };
    for (const game of [...GAME_EMBLEMS, ...EXERCISE_COVERS]) {
      for (const [i, layer] of gameEmblemLayers({ game, size: 120, idPrefix: 'p', open: true }).entries()) {
        holds(layer.painted, await paintedIn([inside(layer.svg)], frame, 2), 1, 3, `${game} part ${i}`);
      }
    }
  }, 30_000);

  it('hold every stop of a road, its milestones and its sandûqs', async () => {
    const square = { x: 0, y: 0, w: PATH_STOP_ART.box, h: PATH_STOP_ART.box };
    const stops = PATH_STOP_LOOKS.flatMap((look) => (['base', 'face'] as const).flatMap((part) => both.map((dark) => inside(pathStopSvg({ look, part, dark, tone: 'meadow' })))));
    holds(PATH_STOP_PAINTED, await paintedIn(stops, square, 2), 1, 6, 'a stop');
    const milestones = both.flatMap((won) => (['base', 'face'] as const).flatMap((part) => both.map((dark) => inside(pathMilestoneSvg({ won, part, dark })))));
    holds(PATH_MILESTONE_PAINTED, await paintedIn(milestones, { x: 0, y: 0, w: PATH_MILESTONE_ART.w, h: PATH_MILESTONE_ART.h }, 2), 1, 6, 'a milestone');
    const chests = both.flatMap((open) => PATH_CHEST_PARTS.flatMap((part) => both.map((dark) => inside(pathChestSvg({ open, part, dark })))));
    holds(PATH_CHEST_PAINTED, await paintedIn(chests, square, 2), 1, 6, 'a sandûq');
  }, 30_000);

  it('hold a pigeon in every pose, with and without its letter, either way round, and its shadow', async () => {
    const square = { x: 0, y: 0, w: 120, h: 120 };
    const ways = both.flatMap((letter) => both.map((facingLeft) => ({ letter, facingLeft })));
    const posed = (flying: boolean): string[] =>
      PIGEON_POSES.filter((pose) => pose.startsWith('fly') === flying).flatMap((pose) => ways.map((way) => inside(letterBirdSvg({ bird: 1, pose, shadow: false, size: 120, ...way }))));
    holds(LETTER_BIRD_PAINTED.standing, await paintedIn(posed(false), square, 2), 1, 6, 'standing');
    holds(LETTER_BIRD_PAINTED.flying, await paintedIn(posed(true), square, 2), 1, 6, 'flying');
    const shadows = PIGEON_POSES.flatMap((pose) => ways.map((way) => inside(letterShadowSvg({ pose, size: 120, ...way }))));
    holds(LETTER_BIRD_PAINTED.shadow, await paintedIn(shadows, square, 2), 1, 6, 'its shadow');
  }, 30_000);
});
