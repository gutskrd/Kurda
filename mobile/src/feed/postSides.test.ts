import { describe, expect, it } from 'vitest';
import { PAGE_GROUNDS, TEXT_LEADING } from '@kurda/shared';
import { layOutSides, setBeside, sidesOf, wordsLarge } from './postSides';

const PHONE = { width: 393, height: 852, room: { top: 108, bottom: 170 }, inset: 16 };
const post = { decor: { paper: { style: 'plain' as const, tone: 'cream' as const, ink: 'navy' as const }, strokes: [], notes: [], sides: { front: 'words' as const, ground: 'river' as const } }, images: [{ url: 'a', alt: null, width: 3, height: 4 }], imageUrl: null, imageAlt: null, title: null, excerpt: 'Roj baş' };

describe('the two sides of a post', () => {
  it('are there only for a post with a picture and something said', () => {
    expect(sidesOf(post)).toEqual({ front: 'words', ground: 'river' });
    expect(sidesOf({ ...post, images: [] })).toBeNull();
    expect(sidesOf({ ...post, excerpt: null })).toBeNull();
    expect(sidesOf({ ...post, decor: null })).toBeNull();
  });

  it('stand as the writer left them until somebody turns them', () => {
    expect([wordsLarge({ front: 'words' }, false), wordsLarge({ front: 'words' }, true)]).toEqual([true, false]);
    expect([wordsLarge({ front: 'picture' }, false), wordsLarge({ front: 'picture' }, true)]).toEqual([false, true]);
  });
});

describe('where the small side stands', () => {
  it('starts at the top where reading starts, inside the room it is given', () => {
    for (const rtl of [false, true]) {
      const { frame, first, shut } = layOutSides({ ...PHONE, rtl });
      expect(first).toBe(rtl ? 'top-right' : 'top-left');
      expect(shut).toEqual([]);
      for (const { x, y } of Object.values(frame.spots)) {
        expect(x).toBeGreaterThanOrEqual(PHONE.inset);
        expect(x + frame.small.width).toBeLessThanOrEqual(PHONE.width - PHONE.inset);
        expect(y).toBeGreaterThanOrEqual(PHONE.room.top);
        expect(y + frame.small.height).toBeLessThanOrEqual(PHONE.height - PHONE.room.bottom);
      }
    }
  });

  it('never stands on the buttons, whichever side they are on', () => {
    expect(layOutSides({ ...PHONE, rtl: false, railTop: 420 }).shut).toEqual(['bottom-right']);
    expect(layOutSides({ ...PHONE, rtl: true, railTop: 420 }).shut).toEqual(['bottom-left']);
    // On a short phone the buttons reach up to it, so that whole side is theirs.
    const short = layOutSides({ width: 320, height: 568, room: { top: 80, bottom: 150 }, inset: 16, rtl: false, railTop: 120 });
    expect(short.shut).toEqual(['bottom-right', 'top-right']);
    expect(short.shut).not.toContain(short.first);
  });
});

describe('the words beside the small side', () => {
  const words = 'Îro min li çem masî dîtin û li ber avê rûniştim heta ku roj çû ava. Ba hênik bû û çivîkan distiran.';

  it('keep clear of it in both places, at one size', () => {
    for (const ground of PAGE_GROUNDS) {
      const { frame } = layOutSides({ ...PHONE, rtl: false });
      const { fit, height, under, over } = setBeside({ frame, room: PHONE.room, ground, bed: 100, text: words, font: 'clean', width: 290, most: 60, least: 20 });
      const card = { top: frame.spots['top-left'].y + frame.small.height, foot: frame.spots['bottom-left'].y };
      expect(under - height / 2).toBeGreaterThanOrEqual(card.top);
      expect(over + height / 2).toBeLessThanOrEqual(card.foot);
      expect(fit.textLines * fit.textSize * TEXT_LEADING).toBeLessThanOrEqual(height + 1);
    }
  });

  it('are cut, never shrunk past reading, when there are too many', () => {
    const { frame } = layOutSides({ ...PHONE, rtl: false });
    const { fit } = setBeside({ frame, room: PHONE.room, ground: 'river', bed: 100, text: words.repeat(12), font: 'clean', width: 290, most: 60, least: 20 });
    expect(fit.cut).toBe(true);
    expect(fit.textSize).toBeGreaterThanOrEqual(17);
  });
});
