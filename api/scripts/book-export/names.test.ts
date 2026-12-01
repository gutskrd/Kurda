/**
 * The road's names as the Arabic and Soranî books print them: wherever the press names someone itself (Hamo's
 * signature, the people pages, a conversation's speakers, a tip's speakers) the name is in the language's script, a
 * translation's names are as its translator wrote them, and every Kurmanji line keeps its names in Latin letters; a
 * German book prints them all as Kurmanji writes them.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { readRoadBookSources } from '../../src/books/sources.js';
import { roadBookCast, roadBookChapters } from '../../src/books/road-book.js';
import { textKey, wordingFor } from '../../src/books/wording.js';
import { captureRoadBook, type TextRun } from './capture.js';

type Lang = 'ar' | 'ckb' | 'de';

/** Each edition's own words for two labels that name someone: Hamo in the language's script, and the app by its own name. */
const LABELS: Record<Lang, Record<string, string>> = {
  ar: { 'Hevalo’s book': 'كتاب Hevalo', 'Hamo’s story': 'حكاية حمو' },
  ckb: { 'Hevalo’s book': 'پەڕتووکی Hevalo', 'Hamo’s story': 'چیرۆکی حەمۆ' },
  de: { 'Hevalo’s book': 'Hevalos Buch', 'Hamo’s story': 'Hamos Geschichte' },
};

const printed = new Map<Lang, TextRun[]>();

beforeAll(async () => {
  const sources = readRoadBookSources();
  for (const lang of ['ar', 'ckb', 'de'] as const) {
    const words = wordingFor(lang, { book: new Map(Object.entries(LABELS[lang]).map(([en, t]) => [textKey(en), t])) });
    const chapters = roadBookChapters(sources.plan, sources.docs, sources.stories, [1], words);
    const book = await captureRoadBook({ chapters, people: roadBookCast(sources.plan, chapters, words), words, extras: sources.extras });
    printed.set(lang, book.runs);
  }
}, 90_000);

/** The runs of an edition set in one face at one size. */
const setIn = (lang: Lang, font: TextRun['font'], size?: number): string[] =>
  printed
    .get(lang)!
    .filter((r) => r.font === font && (size === undefined || r.size === size))
    .map((r) => r.text);
const texts = (lang: Lang): string[] => printed.get(lang)!.map((r) => r.text);

describe('the names in a book', () => {
  it('are written in Arabic and Soranî script wherever the press names someone itself', () => {
    for (const [lang, hamo, hevalo] of [
      ['ar', 'حمو', 'هيفالو'],
      ['ckb', 'حەمۆ', 'هەڤالۆ'],
    ] as const) {
      // the cover's label (in the language's capitals) and the story's header as their translations have them
      expect(texts(lang), lang).toEqual(expect.arrayContaining([LABELS[lang]['Hevalo’s book']!.toLocaleUpperCase(lang), LABELS[lang]['Hamo’s story']]));
      // Hamo's signature under his letter, and the friends on the people pages
      expect(setIn(lang, 'displayItalic', 18), lang).toContain(hamo);
      expect(setIn(lang, 'display', 15), lang).toEqual(expect.arrayContaining([hamo, hevalo]));
      // who speaks in a conversation, and who tells a tip
      expect(setIn(lang, 'bold'), lang).toContain(hamo);
      expect(texts(lang), lang).toContain(`${hevalo}:`);
      // and never in Latin letters there
      expect(texts(lang).filter((t) => /^(HAMO|Hamo:|Hevalo:)$/.test(t)), lang).toEqual([]);
    }
  });

  it('keep their Latin letters inside the Kurmanji, in every edition', () => {
    for (const lang of ['ar', 'ckb', 'de'] as const) expect(texts(lang), lang).toEqual(expect.arrayContaining(['Hevalo sêvê dixwe.', 'Ez jî baş im. Hevalo, tu çawa yî?']));
  });

  it('are printed as Kurmanji writes them in a German book', () => {
    expect(texts('de')).toEqual(expect.arrayContaining(['HEVALOS BUCH', 'HAMOS GESCHICHTE', 'HAMO', 'Hevalo:']));
    expect(setIn('de', 'displayItalic', 18)).toContain('Hamo');
    expect(setIn('de', 'display', 15)).toEqual(expect.arrayContaining(['Hamo', 'Hevalo']));
  });
});
