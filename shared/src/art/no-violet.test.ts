import { describe, expect, it } from 'vitest';
import { EMAIL_PICTURES, emailPictureSvg, emailPictureTone } from './email.js';
import { GAME_EMBLEMS, gameEmblemSvg, gameEmblemTone } from './games.js';
import { IMPOSTOR_EMBLEMS_DRAWN, IMPOSTOR_WAYS_DRAWN, impostorEmblemSvg, impostorWaySvg, impostorWayTone } from './impostor.js';
import { PATH_STOP_TONES } from './path-land.js';

/** Violet to magenta: what the game pictures, the lesson road and the emails no longer wear. */
function isViolet(colour: string): boolean {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16));
  const max = Math.max(r!, g!, b!);
  const chroma = max - Math.min(r!, g!, b!);
  if (chroma < 8) return false;
  const hue = 60 * (max === r ? ((g! - b!) / chroma + 6) % 6 : max === g ? (b! - r!) / chroma + 2 : (r! - g!) / chroma + 4);
  return hue >= 250 && hue <= 330;
}

const violetIn = (svg: string): string[] => [...new Set(svg.match(/#[0-9a-f]{6}\b/gi) ?? [])].filter(isViolet);

describe('Hevalo’s game and email pictures', () => {
  it('catch a violet when one is there', () => {
    expect(['#8a5bd6', '#3b2f63', '#9470cd'].every(isViolet)).toBe(true);
    expect(['#3fa45b', '#2b4250', '#c08a5c', '#ff8fbd'].some(isViolet)).toBe(false);
  });

  it('paint no game’s cover or page tint in violet', () => {
    for (const game of GAME_EMBLEMS) {
      expect(violetIn(gameEmblemSvg({ game })), game).toEqual([]);
      expect(isViolet(gameEmblemTone(game)), game).toBe(false);
    }
  });

  it('deal Xapînok’s cards and ways on slate and walnut, not violet', () => {
    for (const emblem of IMPOSTOR_EMBLEMS_DRAWN) expect(violetIn(impostorEmblemSvg({ emblem })), emblem).toEqual([]);
    for (const way of IMPOSTOR_WAYS_DRAWN) {
      expect(violetIn(impostorWaySvg({ way })), way).toEqual([]);
      expect(isViolet(impostorWayTone(way)), way).toBe(false);
    }
  });

  it('send no email picture in violet', () => {
    for (const picture of EMAIL_PICTURES) {
      expect(violetIn(emailPictureSvg({ picture })), picture).toEqual([]);
      expect(isViolet(emailPictureTone(picture)), picture).toBe(false);
    }
  });

  it('colour no unit of the lesson road violet', () => {
    for (const scheme of ['light', 'dark'] as const) {
      for (const [tone, colours] of Object.entries(PATH_STOP_TONES[scheme])) expect(Object.values(colours).filter(isViolet), `${scheme} ${tone}`).toEqual([]);
    }
  });
});
