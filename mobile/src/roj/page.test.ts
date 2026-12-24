// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
import { ROJ_GROUNDS, ROJ_H, ROJ_PAGE_MAX, WRITING_FONTS, type RojGround } from '@kurda/shared';
import { SMALL_ROOM, isCentred, isUnder, madeWay, setPage, setSmall, setWriting, whileWriting, type PageSetting, type Stand } from './page';
import { SMALL, smallAt } from './stage';

const page = (text: string, ground: RojGround = 'meadow', font: (typeof WRITING_FONTS)[number] = 'clean') => ({ text, ground, font });
const LONG = 'Ez îro cara yekem bi kurdî bi dapîra xwe re axivîm û ew gelek keniya. '.repeat(4).slice(0, ROJ_PAGE_MAX);
const SORANI = 'ئەمڕۆ بۆ یەکەم جار بە کوردی لەگەڵ داپیرم قسەم کرد و ئەو زۆر پێکەنی. '.repeat(4).slice(0, ROJ_PAGE_MAX);
const top = (set: PageSetting, at: Stand): number => at.middle - (set.lines * set.leading) / 2;
const bottom = (set: PageSetting, at: Stand): number => at.middle + (set.lines * set.leading) / 2;

describe('a page of words, large', () => {
  it('sets a few words large and many words smaller, never too small to read', () => {
    expect(setPage(page('Silav!'), true).size).toBe(150);
    const long = setPage(page(LONG), true);
    expect(long.size).toBeGreaterThanOrEqual(54);
    expect(long.size).toBeLessThan(80);
    expect(setPage(page(LONG, 'clay'), true).size).toBeGreaterThanOrEqual(46);
    expect(long.cut).toBe(false);
    expect(setPage(page(Array.from({ length: 24 }, () => 'erê').join('\n')), true).size).toBeGreaterThanOrEqual(34);
  });

  it('keeps every page clear of the photo, the names above and the answer below, wherever the photo stands', () => {
    const under = smallAt('top-left').y + SMALL.height;
    const over = smallAt('bottom-left').y;
    for (const text of ['Silav!', 'Roj baş, hevalno!', LONG, SORANI]) {
      for (const ground of ROJ_GROUNDS) {
        for (const font of WRITING_FONTS) {
          const set = setPage(page(text, ground, font), true);
          expect(top(set, set.under)).toBeGreaterThan(under);
          expect(bottom(set, set.under)).toBeLessThan(ROJ_H - SMALL.end);
          expect(bottom(set, set.over)).toBeLessThan(over);
          expect(top(set, set.over)).toBeGreaterThan(SMALL.end);
        }
      }
    }
  });

  it('keeps the letters’ size as the photo goes to another corner, and only moves them', () => {
    const set = setPage(page(LONG), true);
    expect(set.under.middle).toBeGreaterThan(set.over.middle);
    // A few words have room in the middle whichever corner it is.
    expect(setPage(page('Silav!'), true).over.middle).toBe(setPage(page('Silav!'), false).over.middle);
    expect(isUnder('top-right')).toBe(true);
    expect(isUnder('bottom-left')).toBe(false);
    expect(isUnder(null)).toBe(true);
  });

  it('stays clear of the photo when the words turn out taller than reckoned', () => {
    const set = setPage(page(SORANI), true);
    const tall = (set.lines + 1) * set.leading;
    const known = setPage(page(SORANI), true, tall);
    expect(known.size).toBe(set.size);
    expect(known.under.middle - tall / 2).toBeCloseTo(top(set, set.under), -1);
    expect(known.over.middle + tall / 2).toBeCloseTo(bottom(set, set.over), -1);
  });

  it('moves the painting only when its sun, moon or pot would be under the words', () => {
    expect(madeWay('dawn', 700, 1000)).toBe(0);
    expect(madeWay('dawn', 700, 1384)).toBe(300);
    expect(madeWay('meadow', 300, 900)).toBe(-220);
    expect(madeWay('night', 500, 1400)).toBe(0);
  });

  it('reads as lines from one side only once there is enough to read', () => {
    expect(isCentred('Roj baş, hevalno!')).toBe(true);
    expect(isCentred(LONG)).toBe(false);
  });
});

describe('the same page, small in the corner', () => {
  it('starts with its first words, large enough to read beside a photo, in no more lines than it has room for', () => {
    for (const text of ['Silav!', LONG, SORANI]) {
      for (const font of WRITING_FONTS) {
        const set = setSmall(text, font);
        // Set as a shrunken page, the long one would be a third of this.
        expect(set.size).toBeGreaterThanOrEqual(34);
        expect(set.lines * set.leading).toBeLessThanOrEqual(SMALL_ROOM.height + 1);
      }
    }
    expect(setSmall('Silav!', 'clean')).toMatchObject({ cut: false });
    expect(setSmall(LONG, 'clean')).toMatchObject({ cut: true });
    expect(setSmall(LONG, 'clean').lines).toBeGreaterThanOrEqual(5);
    // Cut words run on, while a verse that fits keeps its lines.
    expect(setSmall(`Yek\n\nDu\n${LONG}`, 'clean').text).toMatch(/^Yek Du Ez/);
    expect(setSmall('Yek\nDu', 'clean').text).toBe('Yek\nDu');
  });

  it('makes a very long word smaller rather than breaking it', () => {
    expect(setSmall('Serkeftinxwazî', 'clean').size).toBeLessThan(setSmall('Silav', 'clean').size);
  });
});

describe('writing it', () => {
  it('leaves the painting as it is where there is room, and moves its sun or moon out of sight over a keyboard', () => {
    expect(whileWriting('meadow', 640, 1180)).toBe(0);
    expect(whileWriting('meadow', 280, 740)).toBe(-520);
    expect(whileWriting('dawn', 640, 1184)).toBe(100);
  });

  it('shows the words in the size they will have, and smaller where the keyboard leaves no room', () => {
    const scale = 0.36;
    for (const text of ['Silav!', 'Roj baş, hevalno!', LONG, SORANI]) {
      const written = setWriting(page(text, 'clay'), { width: 361, height: 420 }, scale, 19);
      expect(written.size).toBeCloseTo(Math.max(19, setPage(page(text, 'clay'), true).size * scale));
      expect(written.width).toBeCloseTo(672 * scale);
    }
    expect(setWriting(page(LONG), { width: 288, height: 150 }, scale, 19).size).toBe(19);
  });
});
