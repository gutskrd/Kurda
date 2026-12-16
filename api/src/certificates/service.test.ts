import { describe, expect, it } from 'vitest';
import { AppError } from '../plugins/errors.js';
import { acceptName, childPublicName, earnedTier, improves, type RoadSize } from './service.js';

const road = (over: Partial<RoadSize> = {}): RoadSize => ({ chapters: 12, chaptersOut: 12, lessons: 180, whole: true, ...over });
const done = (once: number, twice = 0, thrice = 0) => ({ once, twice, thrice });

describe('earnedTier', () => {
  it('stamps one, two or three apples once every lesson is finished that many times', () => {
    expect(earnedTier(road(), done(180))).toBe(1);
    expect(earnedTier(road(), done(180, 180))).toBe(2);
    expect(earnedTier(road(), done(180, 180, 180))).toBe(3);
    expect(earnedTier(road(), done(180, 180, 179))).toBe(2);
  });

  it('stamps nothing while a lesson is unfinished', () => {
    expect(earnedTier(road(), done(179, 179, 179))).toBeNull();
    expect(earnedTier(road(), done(0))).toBeNull();
  });

  it('stamps nothing while part of the road is still to come, or when it has no lessons', () => {
    expect(earnedTier(road({ chaptersOut: 11, whole: false }), done(180, 180, 180))).toBeNull();
    expect(earnedTier(road({ lessons: 0 }), done(0, 0, 0))).toBeNull();
  });
});

describe('improves', () => {
  it('issues a first certificate as soon as a stamp is earned', () => {
    expect(improves(null, 1, road())).toBe(true);
    expect(improves(null, null, road())).toBe(false);
  });

  it('issues again for a better stamp, or the same stamp over a longer road', () => {
    expect(improves({ tier: 1, lessons: 180 }, 2, road())).toBe(true);
    expect(improves({ tier: 2, lessons: 150 }, 2, road())).toBe(true);
  });

  it('never issues the same certificate twice, nor a lesser one', () => {
    expect(improves({ tier: 2, lessons: 180 }, 2, road())).toBe(false);
    expect(improves({ tier: 3, lessons: 150 }, 2, road())).toBe(false);
    expect(improves({ tier: 3, lessons: 180 }, null, road())).toBe(false);
  });
});

describe('acceptName', () => {
  it('tidies a name as the sheet prints it', () => {
    expect(acceptName('  Rojda   Ehmed ')).toBe('Rojda Ehmed');
    expect(acceptName('ژیلا ئەحمەد')).toBe('ژیلا ئەحمەد');
  });

  it('refuses what cannot be printed, as a field error', () => {
    for (const input of ['x', 'https://example.org', '<b>Rojda</b>', 'fuck you']) {
      expect(() => acceptName(input), input).toThrow(AppError);
      try {
        acceptName(input);
      } catch (err) {
        expect((err as AppError).code, input).toBe('INVALID_NAME');
        expect((err as AppError).statusCode, input).toBe(400);
      }
    }
  });
});

describe('childPublicName', () => {
  it('keeps the first name and the initial of the last', () => {
    expect(childPublicName('Rojda Kaya')).toBe('Rojda K.');
    expect(childPublicName('Mîrza Ali Şêx')).toBe('Mîrza Ş.');
    expect(childPublicName('rojda çelik')).toBe('rojda Ç.');
    expect(childPublicName('ژیلا ئەحمەد')).toBe('ژیلا ئ.');
  });

  it('shows a single name as it is', () => {
    expect(childPublicName('Zîn')).toBe('Zîn');
  });
});
