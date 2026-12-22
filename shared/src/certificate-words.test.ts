import { describe, expect, it } from 'vitest';
import { CERTIFICATE_TIERS } from './certificate.js';
import { CERTIFICATE_TITLE, certificateCount, certificateDate, certificateText, certificateWords, countCategory } from './certificate-words.js';
import { APP_LOCALE_CODES, localeDir } from './locales.js';
import { persianDigits } from './digits.js';

const sample = (locale: string, over: Partial<Parameters<typeof certificateText>[0]> = {}) =>
  certificateText({ locale, name: 'Rojda Ehmed', tier: 3, chapters: 12, lessons: 180, issuedOn: '2026-12-03', code: 'HV-7K3M-9QXR-2D5T-8VW0', site: 'hevalo.app/verify', ...over });

describe('certificateWords', () => {
  it('has every line in every app language, written the way that language reads', () => {
    for (const locale of APP_LOCALE_CODES) {
      const w = certificateWords(locale);
      expect(w.dir, locale).toBe(localeDir(locale));
      for (const line of [w.subtitle, w.presented, w.body, w.signer, w.codeLabel, w.date]) expect(line.trim(), locale).not.toBe('');
      expect(w.body, locale).toContain('{chapters}');
      expect(w.body, locale).toContain('{lessons}');
      expect(w.codeLabel, locale).toContain('{site}');
      for (const part of ['{day}', '{month}', '{year}']) expect(w.date, locale).toContain(part);
      expect(w.months, locale).toHaveLength(12);
      expect(new Set(w.months).size, locale).toBe(12);
      for (const tier of CERTIFICATE_TIERS) expect(w.stamp[tier].trim(), `${locale} ${tier}`).not.toBe('');
      expect(new Set(CERTIFICATE_TIERS.map((t) => w.stamp[t])).size, locale).toBe(3);
      for (const counted of [w.chapters, w.lessons]) for (const form of Object.values(counted)) expect(form, locale).toMatch(/#|واحد|ان$/);
    }
  });

  it('speaks English to a language it does not know', () => {
    expect(certificateWords('xx')).toBe(certificateWords('en'));
    expect(certificateWords(null)).toBe(certificateWords('en'));
  });
});

describe('certificateText', () => {
  it('fills every line in every language, with the Kurmanji title on all of them', () => {
    for (const locale of APP_LOCALE_CODES) {
      const t = sample(locale);
      expect(t.title).toBe(CERTIFICATE_TITLE);
      expect(t.name).toBe('Rojda Ehmed');
      for (const [key, line] of Object.entries(t)) {
        expect(line.trim(), `${locale} ${key}`).not.toBe('');
        expect(line, `${locale} ${key}`).not.toMatch(/[{}#]/);
      }
      const digits = (n: string): string => (locale === 'fa' ? persianDigits(n) : n);
      expect(t.body, locale).toContain(digits('12'));
      expect(t.body, locale).toContain(digits('180'));
      expect(t.codeLabel, locale).toContain('hevalo.app/verify');
      expect(t.date, locale).toContain(digits('2026'));
    }
  });

  it('counts in the language’s own forms', () => {
    expect(sample('en').body).toBe('for completing the whole Kurmancî path on Hevalo: 12 chapters and 180 lessons.');
    expect(sample('en', { chapters: 1, lessons: 1 }).body).toBe('for completing the whole Kurmancî path on Hevalo: 1 chapter and 1 lesson.');
    expect(sample('ku').body).toBe('ji bo ku hemû Rêya Kurmancî li ser Hevalo qedand: 12 beş û 180 ders.');
    expect(sample('de', { chapters: 1 }).body).toContain('1 Kapitel und 180 Lektionen');
    expect(sample('ar', { chapters: 12, lessons: 5 }).body).toContain('12 فصلًا و5 دروس');
  });

  it('writes the stamp by its apples and the day as the language does', () => {
    expect(sample('en', { tier: 1 }).stamp).toBe('One apple · every lesson finished');
    expect(sample('en', { tier: 3 }).stamp).toBe('Three golden apples · every lesson finished three times');
    expect(sample('en').date).toBe('3 December 2026');
    expect(certificateDate('ku', '2026-01-09')).toBe('9 Kanûna paşîn 2026');
    expect(certificateDate('nl', '2026-05-31')).toBe('31 mei 2026');
  });
});

describe('countCategory', () => {
  it('follows Arabic by its last two digits', () => {
    const at = (n: number) => countCategory('ar', n);
    expect([0, 1, 2, 3, 10, 11, 99, 100, 101, 102, 103, 111, 200].map(at)).toEqual([
      'zero',
      'one',
      'two',
      'few',
      'few',
      'many',
      'many',
      'other',
      'other',
      'other',
      'few',
      'many',
      'other',
    ]);
  });

  it('counts nought as one in French, and only one as one elsewhere', () => {
    expect(countCategory('fr', 0)).toBe('one');
    expect(countCategory('fr', 1)).toBe('one');
    expect(countCategory('fr', 2)).toBe('other');
    for (const locale of ['en', 'nl', 'de', 'es', 'tr', 'ku', 'ckb', undefined]) {
      expect(countCategory(locale, 0), String(locale)).toBe('other');
      expect(countCategory(locale, 1), String(locale)).toBe('one');
      expect(countCategory(locale, 12), String(locale)).toBe('other');
    }
  });
});

describe('certificateCount', () => {
  it('takes the form for the count, and the general form for any it lacks', () => {
    const lessons = certificateWords('ar').lessons;
    expect(certificateCount('ar', lessons, 1)).toBe('درس واحد');
    expect(certificateCount('ar', lessons, 2)).toBe('درسان');
    expect(certificateCount('ar', lessons, 7)).toBe('7 دروس');
    expect(certificateCount('ar', lessons, 60)).toBe('60 درسًا');
    expect(certificateCount('ar', lessons, 100)).toBe('100 درس');
    // Kurmanji keeps the noun singular after a number, so it has one form
    expect(certificateCount('ku', certificateWords('ku').lessons, 1)).toBe('1 ders');
    expect(certificateCount('ku', certificateWords('ku').lessons, 180)).toBe('180 ders');
  });
});
