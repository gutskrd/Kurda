/**
 * Every English text the book prints comes from the edition's language: a German edition whose catalogues mark every
 * text of the course's and the book's own (and whose stories are marked in their file) is printed, and on every page,
 * once the marked texts are taken away, only Kurmanji is left, with the page's figures, the letters of the alphabet, what
 * the alphabet compares the sounds with in German, and the author's name.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { LATIN_LETTERS, likeFor } from '@kurda/shared';
import { readRoadBookSources } from '../../src/books/sources.js';
import { bookSourceStrings, courseEnglish } from '../../src/books/i18n-check.js';
import { roadBookCast, roadBookChapters, type BookStory } from '../../src/books/road-book.js';
import { AUTHOR } from '../../src/books/prose.js';
import { BOOK_STRINGS, textKey, wordingFor } from '../../src/books/wording.js';
import { lexiconOf } from './blocks.js';
import { captureRoadBook, type TextRun } from './capture.js';

const CHAPTERS = [1, 2];
/** What a translation is marked with here. */
const marked = (text: string): string => `⟦${text}⟧`;

let runs: TextRun[];
let pages: number;
let kurdish: Set<string>;

beforeAll(async () => {
  const sources = readRoadBookSources();
  const course = courseEnglish(sources.docs);
  const own = bookSourceStrings(sources, course).map((s) => s.en);
  // the letters options and tasks are named by are letters, not words
  const letters = new Set<string>([BOOK_STRINGS.optionLetters.en, BOOK_STRINGS.taskLetters.en]);
  const words = wordingFor('de', {
    course: { strings: new Map([...course].map((en) => [en, marked(en)])), answers: new Map(), glossary: new Map() },
    book: new Map(own.filter((en) => !letters.has(en)).map((en) => [textKey(en), marked(en)])),
  });
  const stories: BookStory[] = sources.stories.map((s) => ({
    ...s,
    translations: { ...s.translations, de: (s.translations?.en ?? '').split(/\n\s*\n/).map(marked).join('\n\n') },
    glossary: (s.glossary ?? []).map((g) => ({ ...g, meanings: { ...g.meanings, de: marked(g.meanings.en) } })),
    questions: (s.questions ?? []).map((q) => ({ ...q, translations: { de: { prompt: marked(q.promptEn ?? '') } } })),
  }));
  const chapters = roadBookChapters(sources.plan, sources.docs, stories, CHAPTERS, words);
  const people = roadBookCast(sources.plan, chapters, words);
  const book = await captureRoadBook({ chapters, people, words, extras: sources.extras });
  runs = book.runs;
  pages = book.pages;
  const english = roadBookChapters(sources.plan, sources.docs, sources.stories, CHAPTERS);
  kurdish = new Set(
    [...lexiconOf(english, [], undefined, sources.extras).ku, ...(sources.plan.names ?? []).map((n) => n.name), 'Rêya Kurmancî', 'Sêvan', 'hevalo.app', AUTHOR.name]
      .flatMap((t) => t.toLocaleLowerCase('ku').match(/\p{L}+/gu) ?? []),
  );
  // the alphabet compares each sound with a word of the reader's own language
  for (const l of LATIN_LETTERS) {
    const like = likeFor(l.id, 'de');
    for (const w of `${like?.before ?? ''}${like?.sound ?? ''}${like?.after ?? ''}`.toLocaleLowerCase('de').match(/\p{L}+/gu) ?? []) kurdish.add(w);
  }
}, 60_000);

describe('an edition in another language', () => {
  it('prints nothing but Kurmanji where its catalogues have translated every text', () => {
    const left: string[] = [];
    for (let n = 1; n <= pages; n++) {
      // a piece set straight after the one before it on its line is the same word (the alphabet colours a word's letter)
      const page = runs
        .filter((r) => r.page === n)
        .map((r, i, all) => {
          const before = all[i - 1];
          const on = before !== undefined && Math.abs(before.y - r.y) < 0.5 && Math.abs(before.x + before.width - r.x) < 0.5;
          return `${on ? '' : ' '}${r.text}`;
        })
        .join('');
      // a translation cut short where its place ends loses its closing mark, and one run on from the page before its opening
      const rest = page.replace(/^[^⟦]*⟧/u, ' ').replace(/⟦[^⟧]*(⟧|$)/gu, ' ');
      // a letter of the alphabet is printed in its two cases, Aa
      const word = (w: string): boolean => w.length < 2 || (w.length === 2 && w[0] === w[1]) || kurdish.has(w);
      for (const w of rest.toLocaleLowerCase('ku').match(/\p{L}+/gu) ?? []) if (!word(w)) left.push(`page ${n}: ${w}`);
    }
    expect(left).toEqual([]);
    expect(runs.some((r) => r.text.includes('⟦'))).toBe(true);
  });
});
