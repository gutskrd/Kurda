import { describe, expect, it } from 'vitest';
import { figureDigits, persianDigits } from './digits.js';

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

it('persianDigits writes the digits of a year', () => expect(persianDigits(1404)).toBe('۱۴۰۴'));
