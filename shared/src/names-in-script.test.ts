/**
 * The road's names in Arabic and Soranî (names-in-script.ts): a label takes the language's script there and stays Latin
 * in every other language, and a name is found in its script form as the checks read it.
 */
import { describe, expect, it } from 'vitest';
import { CHARACTER_IDS, CHARACTER_NAMES, characterName } from './characters/index.js';
import { NAMES_IN_SCRIPT, nameForms, nameFromScript, nameIn, writesNamesInScript } from './names-in-script.js';
import { APP_LOCALES } from './locales.js';

describe('a name as a label', () => {
  it('is written in Arabic and Soranî script, and in Latin letters in every other language', () => {
    expect(characterName('hamo', 'ar')).toBe('حمو');
    expect(characterName('hevalo', 'ckb')).toBe('هەڤالۆ');
    expect(characterName('xezo', 'ar')).toBe('خيزو');
    for (const { code } of APP_LOCALES) {
      if (writesNamesInScript(code)) continue;
      for (const id of CHARACTER_IDS) expect(characterName(id, code), `${code} ${id}`).toBe(CHARACTER_NAMES[id]);
    }
    expect(characterName('hamo')).toBe('Hamo');
    expect(characterName('hamo', null)).toBe('Hamo');
  });

  it('has every character in both scripts, and a name a language has not written yet stays as it is', () => {
    for (const lang of ['ar', 'ckb'] as const) for (const id of CHARACTER_IDS) expect(characterName(id, lang)).not.toBe(CHARACTER_NAMES[id]);
    expect(nameIn('Dehak', 'ar')).toBe('الضحّاك');
    expect(nameIn('Dehak', 'ckb')).toBe('زوحاک');
    expect(nameIn('Rojda', 'ar')).toBe('Rojda');
    expect(nameIn('Rojda', 'ckb')).toBe('Rojda');
    // a name decomposed is the same name
    expect(nameIn('Nazê'.normalize('NFD'), 'ckb')).toBe('نازێ');
  });

  it('keeps its table to whole names in Latin letters, written in the language’s own script', () => {
    for (const [lang, names] of Object.entries(NAMES_IN_SCRIPT)) {
      for (const [name, script] of Object.entries(names)) {
        expect(name, lang).toMatch(/^\p{Lu}[\p{L} ]+$/u);
        expect(name.normalize('NFC'), lang).toBe(name);
        expect(script, `${lang} ${name}`).toMatch(/^[\p{Script=Arabic}\p{M} ]+$/u);
      }
    }
  });
});

describe('a name as the checks read it', () => {
  it('may be written in Latin letters or in the language’s script, as may a word of a longer name', () => {
    expect(nameForms('Hamo', 'ar')).toEqual(['Hamo', 'حمو']);
    expect(nameForms('Hamo', 'de')).toEqual(['Hamo']);
    expect(nameForms('Şemsê', 'ar')).toEqual(['Şemsê', 'الجدّة شمسة', 'شمسة']);
    expect(nameForms('Dapîr', 'ckb')).toEqual(['Dapîr', 'داپیرە شەمسێ', 'داپیرە']);
  });

  it('reads a script form back as the name it stands for', () => {
    expect(nameFromScript('حمو', 'ar')).toBe('Hamo');
    expect(nameFromScript('حەمۆ', 'ckb')).toBe('Hamo');
    expect(nameFromScript('حمو', 'de')).toBeNull();
    expect(nameFromScript('تفاحة', 'ar')).toBeNull();
  });
});
