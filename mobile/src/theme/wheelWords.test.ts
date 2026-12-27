import { describe, expect, it, vi } from 'vitest';
import { LOCALES, TRANSLATIONS, type Locale, type TranslationKey } from '../i18n/translations';
import { ARABIC } from './Text';
import { fontScaleCap, typography } from './tokens';
import { RING, petalUnder } from './wheelShape';
import { ringWords, twoLines, wordsWidth, type PetalWords, type SetWords } from './wheelWords';

vi.mock('react-native', () => import('../play/testing/native'));

const SIZE = typography.sizes.text;
const RTL: readonly Locale[] = ['ckb', 'ar', 'fa'];
/** The wheel on phones 320, 360 and 393 wide. */
const RADII = [138, 155, 169];

type Key = TranslationKey;
const OPENS: readonly Key[] = ['chat.reactions.pick', 'profile.share.short', 'post.wheel.notForMe'];
const FIRST: readonly Key[] = ['chat.reactions.pick', 'post.wheel.comment', 'profile.share.short', 'feed.save'];
const RINGS: Readonly<Record<string, readonly Key[]>> = {
  others: [...FIRST, 'chat.preview.gift', 'repost.do', 'post.wheel.clear', 'post.wheel.notForMe', 'stories.library.more'],
  own: [...FIRST, 'post.wheel.clear', 'profile.edit.short', 'post.wheel.replies', 'common.delete', 'stories.library.more'],
  saved: ['chat.reactions.pick', 'post.wheel.comment', 'profile.share.short', 'feed.savedSnack', 'chat.preview.gift', 'repost.do', 'post.wheel.clear', 'post.wheel.notForMe', 'stories.library.more'],
  'turned down': ['post.wheel.mute', 'moderation.report', 'post.wheel.less', 'feed.notInterested'],
};
/** The letters at the usual text size, and at the largest a box of fixed size takes. */
const grown = (locale: Locale, large: boolean): number => (large ? fontScaleCap.fixedBox : RTL.includes(locale) ? ARABIC.size : 1);

/** Whether a petal's words are cut, or reach out of it. */
function faults(set: SetWords, petal: PetalWords, i: number, count: number, radius: number, rtl: boolean): string[] {
  const out: string[] = [];
  const widest = Math.max(...set.lines.map(wordsWidth)) * SIZE * set.fit * petal.grown;
  if (widest > set.width) out.push('cut');
  if (set.lines.length > 2) out.push('more than two lines');
  const bottom = set.y + set.height / 2;
  for (const y of [bottom - set.lines.length * set.line * petal.grown, bottom]) {
    for (const x of [set.x - widest / 2, set.x + widest / 2]) {
      if (petalUnder(x, y, count, radius, rtl) !== i || Math.hypot(x, y) > radius || Math.hypot(x, y) < radius * RING.nub) out.push('outside');
    }
  }
  return out;
}

describe('the words in the round menu’s petals', () => {
  it.each(LOCALES)('lie wholly in their petals in %s, on every phone and at every text size', (locale) => {
    const rtl = RTL.includes(locale);
    const found: string[] = [];
    for (const [ring, keys] of Object.entries(RINGS)) {
      for (const radius of RADII) {
        for (const large of [false, true]) {
          const petals = keys.map((key): PetalWords => ({ label: TRANSLATIONS[locale][key], opens: OPENS.includes(key), grown: grown(locale, large) }));
          ringWords(petals, radius, rtl, SIZE).forEach((set, i) => {
            for (const fault of faults(set, petals[i]!, i, petals.length, radius, rtl)) found.push(`${ring} ${radius}${large ? ' large' : ''}: ${petals[i]!.label} ${fault}`);
          });
        }
      }
    }
    expect(found).toEqual([]);
  });

  it('shares one size over a ring, down to where only the longest words are smaller', () => {
    const fits = (labels: string[]): number[] => ringWords(labels.map((label) => ({ label, grown: 1 })), 169, false, SIZE).map((set) => set.fit);
    expect(new Set(fits(['Save', 'Gift', 'More', 'Edit', 'Delete', 'Share', 'Reply', 'Repost'])).size).toBe(1);
    const mixed = fits(['Save', 'Gift', 'More', 'Edit', 'Delete', 'Share', 'Reply', 'Donaudampfschiff']);
    expect(mixed[7]).toBeLessThan(mixed[0]!);
    expect(mixed[0]).toBeGreaterThanOrEqual(0.65);
  });

  it('breaks words where the longer line is shortest, and never inside one', () => {
    expect(twoLines('Who can reply')).toEqual(['Who can', 'reply']);
    expect(twoLines('Speichern')).toBeNull();
    // Persian writes one word in two parts, with a mark of no width between them.
    expect(twoLines('اشتراک\u200cگذاری')).toEqual(['اشتراک', 'گذاری']);
    expect(twoLines('پست\u200cهای کمتر')).toEqual(['پست\u200cهای', 'کمتر']);
  });

  it('sets a person’s picture larger than an icon, with the name under it on one line', () => {
    const [face, icon] = ringWords([{ label: 'Berfîn Azad', face: true, grown: 1 }, { label: 'More', grown: 1 }, ...Array.from({ length: 6 }, () => ({ label: 'Azad', face: true, grown: 1 }))], 169, false, SIZE);
    expect(face!.picture).toBeGreaterThan(icon!.picture);
    expect(face!.lines).toEqual(['Berfîn Azad']);
  });

  it('gives a picture without words the whole petal', () => {
    const [alone] = ringWords(Array.from({ length: 7 }, () => ({ label: '', face: true, grown: 1 })), 169, false, SIZE);
    expect(alone).toMatchObject({ lines: [], space: 0 });
    expect(alone!.picture).toBe(54);
  });
});
