import { describe, expect, it } from 'vitest';
import { figureDigits, persianDigits, plusFirst, westernDigits } from './digits.js';

describe('westernDigits', () => {
  it('reads what an Arabic, a Soranî or a Persian keyboard types', () => {
    expect([westernDigits('٤٨٢ ٩١٣'), westernDigits('۴۸۲۹۱۳'), westernDigits('+31 6')]).toEqual(['482 913', '482913', '+31 6']);
  });
});

describe('figureDigits', () => {
  it('writes a finished figure in the digits of the language', () => {
    const fa = figureDigits('fa');
    expect([fa(7), fa('4:09'), fa('3/10'), fa('99+'), fa('×5'), fa('40%')]).toEqual(['۷', '۴:۰۹', '۳/۱۰', '۹۹+', '×۵', '۴۰٪']);
    expect(figureDigits('ckb')('4:09')).toBe('٤:٠٩');
  });

  it('leaves the figure alone where 0–9 are written, and in a language it cannot read', () => {
    for (const locale of ['en', 'ku', 'tr', 'ar', 'not a language']) expect(figureDigits(locale)('4:09 40%')).toBe('4:09 40%');
  });
});

describe('plusFirst', () => {
  it('marks a plus in front of a number as Intl does, in Arabic and Persian', () => {
    for (const locale of ['ar', 'fa']) {
      const written = new Intl.NumberFormat(locale, { signDisplay: 'always' }).format(16);
      expect(figureDigits(locale)('+16')).toBe(written);
      expect(plusFirst(locale)(written.slice(1))).toBe(written);
    }
    expect(plusFirst('fa')('پر است: +۱۶ سطل')).toBe('پر است: \u200E+۱۶ سطل');
    expect(plusFirst('ar')('+10–20 XP')).toBe('\u200E+10–20 XP');
  });

  it('leaves a plus that is marked already, belongs to a word, or follows its number', () => {
    for (const text of ['\u200E+۱۶', '\u2068+۱۶ Zêr\u2069', 'Option+6', 'Hevalo+', '۹۹+']) expect(plusFirst('fa')(text)).toBe(text);
  });

  it('changes nothing in the other languages', () => {
    for (const locale of ['en', 'ku', 'ckb', 'tr']) expect(plusFirst(locale)('+16')).toBe('+16');
    expect(figureDigits('ckb')('+16')).toBe('+١٦');
  });
});

it('persianDigits writes the digits of a year', () => expect(persianDigits(1404)).toBe('۱۴۰۴'));
