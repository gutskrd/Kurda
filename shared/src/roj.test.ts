import { describe, expect, it } from 'vitest';
import { SUN_RAYS } from './art/sun-ring.js';
import {
  NO_LAYERS,
  ROJ_PAGE_MAX,
  ROJ_STICKERS_MAX,
  ROJ_TEXTS_MAX,
  ROJ_TEXT_MAX,
  checkRojLayers,
  firstUnseen,
  orderDays,
  raysUntil,
  raysUp,
  rojMillis,
  rojWords,
  settledRojWho,
  type RojDay,
  type RojItem,
  type RojText,
} from './roj.js';

const text = (over: Partial<RojText> = {}): RojText => ({ text: 'Roj baş', x: 500, y: 900, size: 90, turn: 0, font: 'clean', ink: 'white', plate: false, ...over });
const item = (id: string, createdAt: string, seen: boolean): RojItem => ({
  id,
  kind: 'photo',
  picture: 'p',
  face: null,
  ground: null,
  card: null,
  layers: NO_LAYERS,
  createdAt,
  expiresAt: createdAt,
  seen,
  reaction: null,
});
const day = (id: string, items: RojItem[]): RojDay => ({ user: { id, username: id, displayName: null, avatarUrl: null }, items });

describe('the sun going down over a day', () => {
  const from = '2026-03-21T08:00:00.000Z';
  const to = '2026-03-22T08:00:00.000Z';
  const at = (hours: number): number => Date.parse(from) + hours * 3_600_000;

  it('has every ray up as it is shared and the last one until the end', () => {
    expect(raysUp(from, to, at(0))).toBe(SUN_RAYS);
    expect(raysUp(from, to, at(23.99))).toBe(1);
    expect(raysUp(from, to, at(24))).toBe(0);
    expect(raysUp(from, to, at(30))).toBe(0);
  });

  it('sets one ray after another', () => {
    const seen = Array.from({ length: 25 }, (_, h) => raysUp(from, to, at(h)));
    expect(seen).toEqual([...seen].sort((a, b) => b - a));
    expect(raysUp(from, to, at(12))).toBe(11);
  });

  it('is never fuller than the sun when a phone’s clock runs behind', () => {
    expect(raysUp(from, to, at(-5))).toBe(SUN_RAYS);
    expect(raysUp(to, from, at(1))).toBe(0);
  });
});

describe('the sun seen from outside a day, by its end alone', () => {
  it('has as many rays up as the day itself has', () => {
    const until = '2026-03-22T08:00:00.000Z';
    const at = (hours: number): number => Date.parse(until) - hours * 3_600_000;
    expect(raysUntil(until, at(24))).toBe(SUN_RAYS);
    expect(raysUntil(until, at(12))).toBe(11);
    expect(raysUntil(until, at(0))).toBe(0);
  });
});

describe('who a day is for', () => {
  it('lets everyone react only where everyone sees it', () => {
    expect(settledRojWho({ audience: 'friends', answers: 'everyone' }, true)).toEqual({ audience: 'friends', answers: 'friends' });
    expect(settledRojWho({ audience: 'everyone', answers: 'friends' }, true)).toEqual({ audience: 'everyone', answers: 'friends' });
    expect(settledRojWho({ audience: 'everyone', answers: 'nobody' }, true)).toEqual({ audience: 'everyone', answers: 'nobody' });
  });

  it('is friends at most for anyone not known to be an adult, and stays closed where they closed it', () => {
    expect(settledRojWho({ audience: 'everyone', answers: 'everyone' }, false)).toEqual({ audience: 'friends', answers: 'friends' });
    expect(settledRojWho({ audience: 'everyone', answers: 'nobody' }, false)).toEqual({ audience: 'friends', answers: 'nobody' });
  });
});

describe('the row of friends’ days', () => {
  it('puts something new first, then the rest, each newest first, and leaves out an empty day', () => {
    const days = [
      day('seen-late', [item('a', '2026-01-01T12:00:00Z', true)]),
      day('new-early', [item('b', '2026-01-01T06:00:00Z', true), item('c', '2026-01-01T07:00:00Z', false)]),
      day('nothing', []),
      day('new-late', [item('d', '2026-01-01T09:00:00Z', false)]),
      day('seen-early', [item('e', '2026-01-01T05:00:00Z', true)]),
    ];
    expect(orderDays(days).map((d) => d.user.id)).toEqual(['new-late', 'new-early', 'seen-late', 'seen-early']);
  });

  it('opens a day at the first one not seen, and from the start when all are', () => {
    expect(firstUnseen([{ seen: true }, { seen: false }, { seen: false }])).toBe(1);
    expect(firstUnseen([{ seen: true }, { seen: true }])).toBe(0);
    expect(firstUnseen([])).toBe(0);
  });
});

describe('how long one stays', () => {
  it('gives a second picture and longer words more time, within reason', () => {
    const none = rojMillis(NO_LAYERS, 'photo');
    expect(rojMillis(NO_LAYERS, 'rubiru')).toBeGreaterThan(none);
    expect(rojMillis({ ...NO_LAYERS, texts: [text({ text: 'x'.repeat(120) })] }, 'photo')).toBeGreaterThan(none);
    expect(rojMillis({ ...NO_LAYERS, texts: Array.from({ length: 6 }, () => text({ text: 'x'.repeat(200) })) }, 'words')).toBe(15_000);
  });

  it('counts a page of words as a second side and its words as words to read', () => {
    const of = (said: string) => rojMillis({ ...NO_LAYERS, page: { text: said, ground: 'tea', font: 'clean' } }, 'photo');
    expect(of('Silav')).toBe(rojMillis(NO_LAYERS, 'rubiru'));
    expect(of('x'.repeat(120))).toBeGreaterThan(of('Silav'));
    expect(of('x'.repeat(ROJ_PAGE_MAX))).toBe(15_000);
  });
});

describe('what lies over a picture', () => {
  const ok = (raw: unknown, kind: 'photo' | 'rubiru' | 'words' = 'photo') => {
    const checked = checkRojLayers(raw, kind);
    if (!checked.ok) throw new Error(checked.problem);
    return checked.value;
  };

  it('takes nothing at all on a photo, and something to say on words alone', () => {
    expect(ok(undefined)).toEqual(NO_LAYERS);
    expect(ok({}, 'rubiru')).toEqual(NO_LAYERS);
    expect(checkRojLayers({}, 'words')).toEqual({ ok: false, problem: 'empty' });
    expect(checkRojLayers({ texts: [text({ text: ' \n ' })] }, 'words')).toEqual({ ok: false, problem: 'empty' });
    expect(ok({ word: { id: 'tea', x: 500, y: 300 } }, 'words').word).toEqual({ id: 'tea', x: 500, y: 300 });
  });

  it('keeps known fields only, inside the frame and its sizes', () => {
    const value = ok({ texts: [{ ...text({ x: -40, y: 99_999, size: 9000, turn: 720 }), html: '<b>' }], stickers: [{ kind: 'tea', x: 1, y: 2.26, size: 1, turn: 0, on: 3 }], other: 1 });
    expect(value.texts).toEqual([text({ x: 0, y: 1778, size: 200, turn: 180 })]);
    expect(value.stickers).toEqual([{ kind: 'tea', x: 1, y: 2.3, size: 120, turn: 0 }]);
    expect(Object.keys(value).sort()).toEqual(['stickers', 'texts', 'word']);
  });

  it('cleans a text like a note, line by line', () => {
    expect(ok({ texts: [text({ text: '  Roj   baş\u0000 \r\n  heval  \n' })] }).texts[0]!.text).toBe('Roj baş\nheval');
  });

  it('keeps the corner of a Rûbirû’s small picture, and of nothing else', () => {
    expect(checkRojLayers({ corner: 'bottom-right' }, 'rubiru')).toEqual({ ok: true, value: { texts: [], stickers: [], word: null, corner: 'bottom-right' } });
    expect(checkRojLayers({ corner: 'bottom-right' }, 'photo')).toEqual({ ok: true, value: { texts: [], stickers: [], word: null } });
    expect(checkRojLayers({ corner: 'middle' }, 'rubiru').ok).toBe(false);
  });

  const page = { text: 'Roj baş', ground: 'tea', font: 'book' } as const;

  it('gives a photo a page of words as its other side, with the corner it stands in', () => {
    expect(ok({ page: { ...page, text: '  Roj   baş \n\n\n\n heval ', ink: 'rose' }, corner: 'bottom-left' })).toEqual({ ...NO_LAYERS, corner: 'bottom-left', page: { ...page, text: 'Roj baş\n\nheval' } });
    expect(ok({ page: { ...page, first: true } }).page).toEqual({ ...page, first: true });
    expect(ok({ page: { ...page, first: 'yes' } }).page).toEqual(page);
  });

  it('has no page, and so no corner, without words or on anything but a photo', () => {
    expect(ok({ page: { ...page, text: ' \n ' }, corner: 'bottom-left' })).toEqual(NO_LAYERS);
    expect(ok({ page: null })).toEqual(NO_LAYERS);
    expect(ok({ page, corner: 'top-right' }, 'rubiru')).toEqual({ ...NO_LAYERS, corner: 'top-right' });
    expect(checkRojLayers({ page }, 'words')).toEqual({ ok: false, problem: 'empty' });
    expect(checkRojLayers({ page, corner: 'top-right' }, 'card')).toEqual({ ok: true, value: NO_LAYERS });
  });

  it('refuses a page that is too long, or on no ground or in no face there is', () => {
    expect(ok({ page: { ...page, text: '🌞'.repeat(ROJ_PAGE_MAX) } }).page!.text).toHaveLength(ROJ_PAGE_MAX * 2);
    expect(checkRojLayers({ page: { ...page, text: 'x'.repeat(ROJ_PAGE_MAX + 1) } }, 'photo')).toEqual({ ok: false, problem: 'text' });
    for (const raw of ['x', [], { ...page, text: 7 }, { ...page, ground: 'lava' }, { ...page, ground: 'constructor' }, { ...page, font: undefined }])
      expect(checkRojLayers({ page: raw }, 'photo'), JSON.stringify(raw)).toEqual({ ok: false, problem: 'shape' });
  });

  it('refuses what is too much, too long or no layer at all', () => {
    expect(checkRojLayers({ texts: Array.from({ length: ROJ_TEXTS_MAX + 1 }, () => text()) }, 'photo')).toEqual({ ok: false, problem: 'too-many' });
    expect(checkRojLayers({ stickers: Array.from({ length: ROJ_STICKERS_MAX + 1 }, () => ({})) }, 'photo')).toEqual({ ok: false, problem: 'too-many' });
    expect(checkRojLayers({ texts: [text({ text: 'x'.repeat(ROJ_TEXT_MAX + 1) })] }, 'photo')).toEqual({ ok: false, problem: 'text' });
    for (const raw of ['x', [], { texts: 'x' }, { texts: [null] }, { texts: [text({ x: Number.NaN })] }, { texts: [{ ...text(), ink: 'purple' }] }, { stickers: [{ kind: 'nothing', x: 0, y: 0, size: 200 }] }, { word: { id: 'constructor', x: 0, y: 0 } }, { word: 'tea' }])
      expect(checkRojLayers(raw, 'photo'), JSON.stringify(raw)).toEqual({ ok: false, problem: 'shape' });
  });

  it('gives its words to be read, checked or reported', () => {
    expect(rojWords({ ...NO_LAYERS, texts: [text(), text({ text: 'Çay' })] })).toBe('Roj baş\nÇay');
    // The other side is read too, the one seen first before the other.
    const two = { ...NO_LAYERS, texts: [text({ text: 'Çay' })], page };
    expect(rojWords(two)).toBe('Çay\nRoj baş');
    expect(rojWords({ ...two, page: { ...page, first: true } })).toBe('Roj baş\nÇay');
  });
});
