/**
 * The share cards' drawings (cast.ts): the friends posed from the rig's own layers, the apple whole or with the bite that
 * gives Hevalo away, and the postmark in one ink. Each is deterministic and refuses what it cannot draw.
 */
import { describe, expect, it } from 'vitest';
import { appleSvg, castSvg, postmarkSvg, type CastPose, type CastWho } from './cast.js';
import { characterArt, cropBody, cropBox } from '../characters/index.js';
import { n, prefixFor } from './svg.js';
import { wordPictureSvg } from './word-pictures.js';

const POSES: { [K in CastWho]: CastPose<K>[] } = { hevalo: ['caught', 'pleased', 'curious'], hamo: ['proud', 'laughing', 'telling'] };

describe('the share cards’ drawings', () => {
  it('draw the word pictures’ own apple, whole', () => {
    const paths = (svg: string): string[] => [...svg.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]!);
    const whole = paths(appleSvg());
    for (const d of new Set(paths(wordPictureSvg({ id: 'apple' })))) expect(whole, d).toContain(d);
    expect(appleSvg()).not.toContain('#f8e6b4');
    expect(appleSvg({ title: 'sêv', idPrefix: 'corner4' })).toContain('aria-labelledby="corner4t"');
  });

  it('cancel a stamp in one ink, and nothing else', () => {
    const svg = postmarkSvg({ ink: '#862be2' });
    for (const m of svg.matchAll(/<path ([^>]*)\/>/g)) {
      expect(m[1]).toContain('fill="none"');
      expect(m[1]).toContain('stroke="#862be2"');
      expect(m[1]).toContain('stroke-linecap="round"');
    }
    expect(svg).not.toBe(postmarkSvg({ ink: '#1f4f8f' }));
  });

  it('pose the friends without redrawing them: the rig’s own layers, put together another way', () => {
    const seen = new Set<string>();
    for (const who of Object.keys(POSES) as CastWho[]) {
      for (const pose of POSES[who]) {
        for (const crop of ['bust', 'full'] as const) {
          const svg = castSvg({ who, pose, crop } as Parameters<typeof castSvg>[0]);
          const art = characterArt(who, prefixFor(undefined, 'cast', who, String(pose), crop));
          const frame = cropBox(art, crop);
          expect(svg).toContain(`viewBox="${frame.x} ${frame.y} ${frame.w} ${frame.h}"`);
          expect(svg).toContain(`<title id="${prefixFor(undefined, 'cast', who, String(pose), crop)}t">${art.name}</title>`);
          expect(svg, `${who} ${String(pose)}`).toContain(cropBody(art, crop));
          if (art.rig) for (const layer of [art.rig.crown, art.rig.face, art.rig.look.whites]) expect(svg, `${who} ${String(pose)}`).toContain(layer);
          if (art.moustache) expect(svg, `${who} ${String(pose)}`).toContain(art.moustache.body);
          expect(seen.has(svg)).toBe(false);
          seen.add(svg);
        }
      }
    }
    expect(castSvg({ who: 'hevalo', pose: 'caught' })).toBe(castSvg({ who: 'hevalo', pose: 'caught' }));
    expect(castSvg({ who: 'hamo', pose: 'proud', width: 90 })).toContain('width="90"');
  });

  it('give each pose what tells it apart: a bitten apple in the deer’s mouth, the lift of a moustache', () => {
    const caught = castSvg({ who: 'hevalo', pose: 'caught' });
    expect(caught).toContain('fill="#e0503f"');
    expect(caught).toContain('fill="#f8e6b4"');
    expect(caught).toMatch(/A[\d.]+ [\d.]+ 0 0 [01] /);
    expect(castSvg({ who: 'hevalo', pose: 'pleased' })).not.toContain('fill="#e0503f"');
    const art = characterArt('hamo', prefixFor(undefined, 'cast', 'hamo', 'proud', 'bust'));
    const { x, y } = art.moustache!.end.pivot;
    expect(castSvg({ who: 'hamo', pose: 'proud' })).toContain(`<g transform="rotate(7 ${n(x)} ${n(y)})">${art.moustache!.end.art}</g>`);
    expect(castSvg({ who: 'hamo', pose: 'telling' })).not.toContain('rotate(7 ');
  });

  it('refuse what they cannot draw', () => {
    for (const ink of ['red', '#FFF', '#12345', '#GGGGGG', 'url(#a)']) expect(() => postmarkSvg({ ink }), ink).toThrow(RangeError);
    for (const size of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => appleSvg({ size }), String(size)).toThrow(RangeError);
      expect(() => castSvg({ who: 'hamo', pose: 'proud', width: size }), String(size)).toThrow(RangeError);
    }
    expect(() => castSvg({ who: 'hevalo', pose: 'flying' as CastPose<'hevalo'> })).toThrow(RangeError);
    expect(() => castSvg({ who: 'hevalo', pose: 'toString' as CastPose<'hevalo'> })).toThrow(RangeError);
    expect(() => castSvg({ who: 'xezo' as CastWho, pose: 'proud' as never })).toThrow(RangeError);
  });
});
