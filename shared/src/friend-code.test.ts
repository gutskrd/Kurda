import { describe, expect, it } from 'vitest';
import { FRIEND_CODE_QUIET, friendCodeDrawing, friendCodeText, friendCodeUrl, friendCodeUserId } from './friend-code.js';
import { qrModules } from './qr.js';

const SITE = 'https://hevalo.app';
const ID = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
const UNIT = 10;

describe('the address a friend code holds', () => {
  it('is the short add path on the site, by the id in lower case', () => {
    expect(friendCodeUrl(SITE, ID)).toBe(`${SITE}/add/${ID}`);
    expect(friendCodeUrl(`${SITE}/`, ID.toUpperCase())).toBe(`${SITE}/add/${ID}`);
  });

  it('is carried in capitals, which the code stores more densely, unless capitals would change it', () => {
    expect(friendCodeText(friendCodeUrl(SITE, ID))).toBe(`HTTPS://HEVALO.APP/ADD/${ID.toUpperCase()}`);
    expect(friendCodeText('https://my_site.test/add/x')).toBe('https://my_site.test/add/x');
  });
});

describe('reading a scanned code back', () => {
  const read = (text: string): string | null => friendCodeUserId(text, [SITE]);

  it('finds the person in a friend code or a shared profile link, in any case', () => {
    expect(read(`${SITE}/add/${ID}`)).toBe(ID);
    expect(read(friendCodeText(friendCodeUrl(SITE, ID)))).toBe(ID);
    expect(read(`${SITE}/app/users/${ID}`)).toBe(ID);
    expect(read(`  ${SITE}/add/${ID}/  `)).toBe(ID);
    expect(read(`${SITE}/add/${ID}?from=share#top`)).toBe(ID);
    expect(friendCodeUserId(`http://localhost:5173/ADD/${ID}`, [SITE, 'http://localhost:5173/'])).toBe(ID);
  });

  it('ignores anything that is not a profile on the site itself', () => {
    for (const text of [
      '',
      ID,
      'hello',
      `http://hevalo.app/add/${ID}`,
      `https://hevalo.app.example.org/add/${ID}`,
      `https://evil.example/https://hevalo.app/add/${ID}`,
      `https://someone@hevalo.app/add/${ID}`,
      `https://hevalo.app:8443/add/${ID}`,
      `https://www.hevalo.app/add/${ID}`,
      `${SITE}/add/not-an-id`,
      `${SITE}/add/${ID}/more`,
      `${SITE}/join/quiz/ABCDEF`,
      `${SITE}/app/users/${ID}x`,
      `${SITE}/add/${ID} and more`,
      `hevalo://app/users/${ID}`,
    ]) {
      expect(read(text), text).toBeNull();
    }
  });
});

describe('qrModules', () => {
  it('keeps medium correction by default, and takes a higher level when asked', () => {
    const url = `${SITE}/c/0123456789ABCDEF`;
    expect(qrModules(url)).toEqual(qrModules(url, 'M'));
    expect(qrModules(url, 'H').length).toBeGreaterThan(qrModules(url, 'M').length);
  });

  it('stores an address in capitals in fewer modules than the same address in small letters', () => {
    const url = friendCodeUrl(SITE, ID);
    expect(qrModules(friendCodeText(url), 'H').length).toBeLessThan(qrModules(url, 'H').length);
  });
});

describe('friendCodeDrawing', () => {
  const art = friendCodeDrawing(friendCodeText(friendCodeUrl(SITE, ID)));

  it('is a sparse code of 37 modules a side with its quiet zone round it', () => {
    expect(art.modules).toBe(37);
    expect(art.size).toBe((37 + 2 * FRIEND_CODE_QUIET) * UNIT);
  });

  it('draws the same path every time, inside its square', () => {
    expect(friendCodeDrawing(friendCodeText(friendCodeUrl(SITE, ID)))).toEqual(art);
    const numbers = (art.d.match(/[MHV]-?[\d.]+(?: -?[\d.]+)?/g) ?? []).flatMap((m) => m.slice(1).split(' ').map(Number));
    expect(numbers.length).toBeGreaterThan(100);
    for (const v of numbers) {
      expect(v).toBeGreaterThanOrEqual(FRIEND_CODE_QUIET * UNIT);
      expect(v).toBeLessThanOrEqual(art.size - FRIEND_CODE_QUIET * UNIT);
    }
  });

  it('keeps the deer’s tile in the middle, under a fifth of the code’s width, with paper round it', () => {
    const mark = art.mark!;
    expect(mark).not.toBeNull();
    expect(mark.x + mark.size / 2).toBeCloseTo(art.size / 2);
    expect(mark.y).toBe(mark.x);
    expect(mark.size).toBeLessThan(art.modules * UNIT * 0.2);
    expect(mark.deer.x).toBeGreaterThan(mark.x);
    expect(mark.deer.x + mark.deer.scale * 100).toBeLessThan(mark.x + mark.size);
  });

  it('clears the middle only where no pattern a camera needs is, and gives a dense code no mark', () => {
    // Versions 2 to 6 have one alignment pattern, 7 modules from the far corner; from version 7 one sits in the middle.
    for (const length of [10, 20, 30, 45, 60, 80, 90]) {
      const text = 'A'.repeat(length);
      const drawn = friendCodeDrawing(text);
      const modules = drawn.modules;
      if (modules > 41) {
        expect(drawn.mark, `${modules}`).toBeNull();
        continue;
      }
      if (!drawn.mark) continue;
      const from = drawn.mark.x / UNIT - FRIEND_CODE_QUIET - 0.5;
      const to = from + drawn.mark.size / UNIT + 1;
      const align = modules - 7;
      expect(to, `${modules}`).toBeLessThanOrEqual(align - 2);
      expect(from, `${modules}`).toBeGreaterThan(8);
    }
    expect(friendCodeDrawing('A'.repeat(300)).mark).toBeNull();
  });
});
