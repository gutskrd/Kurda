import { describe, expect, it } from 'vitest';
import { filterText, normalize, seriousCategory } from './filter.js';

describe('normalize', () => {
  it('folds diacritics, case, leetspeak and strips separators', () => {
    expect(normalize('F.U.C.K')).toBe('fuck');
    expect(normalize('sh1t')).toBe('shit');
    expect(normalize('ŞİT')).toBe('sit');
  });

  it('folds accents, dotless i, full-width letters and look-alikes from other alphabets', () => {
    expect(normalize('maricón')).toBe('maricon');
    expect(normalize('kıro')).toBe('kiro');
    expect(normalize('ｆｕｃｋ')).toBe('fuck');
    // Cyrillic а and с standing in for Latin letters
    expect(normalize('f\u0430\u0441e')).toBe('face');
  });

  it('folds the Arabic, Persian and Sorani keyboards’ letters and drops vowel marks and the stretch', () => {
    const plain = normalize('قحبة');
    expect(normalize('قَحْبَة')).toBe(plain);
    expect(normalize('قحـــبة')).toBe(plain);
    expect(normalize('قحبه')).toBe(plain);
    expect(normalize('قەحبە')).toBe(normalize('قهحبه'));
    expect(normalize('كس')).toBe(normalize('کس'));
  });
});

describe('filterText', () => {
  it('leaves clean text untouched', () => {
    const r = filterText('silav hevalno, çawa yî?');
    expect(r.flagged).toBe(false);
    expect(r.masked).toBe('silav hevalno, çawa yî?');
  });

  it('masks a plain profanity and flags it', () => {
    const r = filterText('you are a fuck');
    expect(r.masked).toContain('****');
    expect(r.masked).not.toContain('fuck');
    expect(r.flagged).toBe(true);
    expect(r.hits).toContain('fuck');
  });

  it('defeats diacritic / separator / leet / repeat evasion', () => {
    expect(filterText('f.u.c.k you').flagged).toBe(true);
    expect(filterText('fuuuuck').flagged).toBe(true);
    expect(filterText('sh1t happens').masked).not.toContain('sh1t');
  });

  it('names each listed word once, as the list spells it, never as it was written', () => {
    expect(filterText('fuuuuck, F.U.C.K and sh1t').hits).toEqual(['fuck', 'shit']);
  });

  it('tells sexual words apart from plain swearing', () => {
    expect(seriousCategory(filterText('shit, you bastard').hits)).toBeNull();
    expect(seriousCategory(filterText('send me your d1ck pic').hits)).toBe('sexual');
    expect(seriousCategory([])).toBeNull();
  });

  it('flags spaced-out evasion even if it cannot cleanly mask it', () => {
    expect(filterText('f u c k').flagged).toBe(true);
  });

  it('masks Arabic-script words, also with “the” or “and” joined to the front', () => {
    const r = filterText('يا شرموطة والشرموطة');
    expect(r.masked).not.toContain('شرموطة');
    expect(r.hits).toEqual([normalize('شرموطة')]);
    expect(seriousCategory(r.hits)).toBe('sexual');
    expect(filterText('قەحبە').flagged).toBe(true);
  });

  it('knows Persian swearing, and leaves the Persian for “someone” alone', () => {
    expect(seriousCategory(filterText('جنده').hits)).toBe('sexual');
    expect(filterText('حروم‌زاده').flagged).toBe(true);
    for (const text of ['هیچ کس اینجا نیست', 'الکس و کس دیگری آمدند', 'گوهرهایتان را جمع کنید']) expect(filterText(text), text).toMatchObject({ flagged: false });
    expect(seriousCategory(filterText('كس').hits)).toBe('sexual');
  });

  it('marks slurs as hate, with plurals of the long stems and a slur spelled a letter at a time', () => {
    expect(seriousCategory(filterText('those n1ggers').hits)).toBe('hate');
    expect(seriousCategory(filterText('you k i k e').hits)).toBe('hate');
    expect(seriousCategory(filterText('du Kanaken!').hits)).toBe('hate');
    expect(seriousCategory(filterText('Sieg Heil!').hits)).toBe('hate');
    expect(filterText('du Kanaken!').masked).toBe('du ********');
    // hate outranks sexual words in the same message
    expect(seriousCategory(filterText('gook, dick').hits)).toBe('hate');
  });

  it('never takes ordinary words for slurs, inside a word or across words', () => {
    for (const text of [
      'Niger and Nigeria are neighbours',
      'we negeren hem en spelen met knikkers',
      'o ki kendini bilir',
      'a chink of light through the door',
      'go okay, then wet back home',
      'je suis en retard, pédagogue',
      'Ibn Sina and Abdullah',
      'ez û tu, dê û bav',
      'the year 1488 and 14.88 euros',
    ]) {
      expect(filterText(text), text).toMatchObject({ flagged: false, hits: [] });
    }
  });

  it('leaves everyday words of every language alone, also where they look like a listed one', () => {
    for (const text of [
      'keriyek nan', 'min kir, wê kir', 'Kerîm', 'Kalbûn', // Kurmancî
      'sık sık geliyorum', 'kalbimde', 'askeri', 'çay şekerinin rengi', // Turkish
      'mieux qu’un livre', "plus qu'un mot", 'chacun trouve', // French
      'de suiker is op', 'een markering', // Dutch
      'das Brot ist sehr dick', 'die Bäckerin', 'das Kalb', // German
      'finish it', 'a bit cheaper', 'nice pic', // English
    ]) {
      expect(filterText(text), text).toMatchObject({ masked: text, flagged: false, hits: [] });
    }
  });

  it('still knows the listed word from the everyday one beside it', () => {
    expect(seriousCategory(filterText('sik').hits)).toBe('sexual');
    expect(seriousCategory(filterText('kîr').hits)).toBe('sexual');
    expect(seriousCategory(filterText('dein dick pic').hits)).toBe('sexual');
    expect(filterText('sen bir piçsin, piç!').flagged).toBe(true);
    expect(filterText('fuckyou').hits).toEqual(['fuck']);
  });

  it('does not false-positive on innocent words', () => {
    // "assassin" contains "ass" but whole-token match avoids the Scunthorpe trap
    expect(filterText('the assassin walked past class').flagged).toBe(false);
  });
});
