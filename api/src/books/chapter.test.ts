/**
 * A chapter set into pages (chapter.ts) on the road's own chapters: practice always opens a page and keeps its matching
 * task whole; a part never opens at a page foot with its lessons overleaf; a lesson's lines never open a page cut off
 * from its words, and a last word never heads a page alone; and the closing pictures never give away "Name the pictures".
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { HUES, parseInline } from '@kurda/shared';
import { chapterBlocks, chapterPictures, lessonBlocks, noteSpans, speakerNamed } from './chapter.js';
import { paginate, type FlowPage } from './flow.js';
import type { Block } from './page.js';
import { roadBookChapters, type BookChapter, type BookLesson } from './road-book.js';
import { Press, TEXT } from './sheet.js';
import { loadRoadBookSources } from './sources.js';
import { ENGLISH, wordingFor } from './wording.js';

const press = new Press('a test of the chapters');
const places = new Map<string, number>([['passport', 4]]);
let chapters: BookChapter[] = [];

beforeAll(async () => {
  const { plan, docs, stories } = await loadRoadBookSources();
  chapters = roadBookChapters(plan, docs, stories, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
});

/** A chapter's run and its pages, and which page a block of it is on. */
function laidOut(c: BookChapter): { blocks: Block[]; pages: FlowPage[]; pageOf: (index: number) => number } {
  const blocks = chapterBlocks(press, c, places);
  const pages = paginate(blocks, TEXT.room);
  return { blocks, pages, pageOf: (index) => pages.findIndex((p) => index >= p.from && index < p.to) };
}

/** A lesson with these many words and two lines to read, in a chapter of the road's. */
function lessonWith(count: number, long = 0): BookLesson {
  const words = Array.from({ length: count }, (_, i) => ({ ku: `peyv${i}`, en: 'a word', gender: null, pos: null, picture: null }));
  const longs = Array.from({ length: long }, (_, i) => ({ ku: `gotin${i}`, en: 'a word whose meaning takes a good deal of explaining, as a phrase learnt whole does, so it is set across the page', gender: null, pos: null, picture: null }));
  return {
    key: 'u99s1l1',
    position: 1,
    titleKu: 'Ceribandin',
    titleEn: 'A test',
    focus: 'meet',
    beat: 'Hamo tries the book.',
    words: [...words, ...longs],
    say: null,
    sentences: [
      { ku: 'Ev ceribandin e.', en: 'This is a test.' },
      { ku: 'Ev jî.', en: 'So is this.' },
    ],
    dialogue: null,
  } as BookLesson;
}

describe('a chapter of the book', () => {
  it('opens every chapter’s practice on a page of its own, or under a story that leaves its page half empty, with “Join them up” whole on it', () => {
    for (const c of chapters) {
      const { blocks, pages, pageOf } = laidOut(c);
      const banner = blocks.findIndex((b) => b.section === 'With a pencil');
      expect(banner, `chapter ${c.number}`).toBeGreaterThan(0);
      const page = pages[pageOf(banner)]!;
      if (page.from !== banner) expect(paginate(blocks.slice(page.from, banner), TEXT.room)[0]!.used, `chapter ${c.number}`).toBeLessThan(TEXT.room / 2);
      // the banner, the task's heading and every row of the task but the last are kept, so all of them share the banner's page
      let end = banner;
      while (blocks[end]!.keep) end += 1;
      expect(pageOf(end), `chapter ${c.number}`).toBe(pageOf(banner));
    }
  });

  it('never opens a part at the foot of a page with its first lesson overleaf', () => {
    for (const c of chapters) {
      const { blocks, pageOf } = laidOut(c);
      blocks.forEach((b, i) => {
        if (!b.anchor || !/:part\d+$/.test(b.anchor)) return;
        // the part's band is kept with its first lesson's scene, which holds to the lesson's words
        expect(b.keep, `${b.anchor}`).toBe(true);
        expect(blocks[i + 1]!.hold, `${b.anchor}`).toBe(true);
        expect(pageOf(i + 1), `${b.anchor}`).toBe(pageOf(i));
      });
    }
  });

  it('keeps a lesson’s words and the lines read with them in one piece, which a page always has room for', () => {
    const c = chapters[0]!;
    // four words are two rows of two, not three and one; every row and the first line read with them go with what follows
    const four = lessonBlocks(press, c, lessonWith(4));
    expect(four.words).toHaveLength(2);
    expect(four.words.every((w) => w.keep)).toBe(true);
    expect(four.lines.map((l) => l.keep ?? false)).toEqual([true, false]);
    // seven are three, three and one; a word set across the page is a row of one; both whole with their lines
    const seven = lessonBlocks(press, c, lessonWith(7));
    expect(seven.words).toHaveLength(3);
    expect(seven.words.every((w) => w.keep)).toBe(true);
    const long = lessonBlocks(press, c, lessonWith(3, 1));
    expect(long.words).toHaveLength(2);
    expect(long.words.every((w) => w.keep)).toBe(true);
    // the scene holds to its words, and closes its page alone only where taking it over would leave the page half empty
    expect(four.strip).toMatchObject({ hold: true, holdShare: 0.5 });
    // and no lesson of the road has more words and lines to read than a page holds, so none is ever split
    for (const ch of chapters) {
      for (const lesson of ch.parts.flatMap((p) => p.lessons)) {
        const { words, lines } = lessonBlocks(press, ch, lesson);
        const piece = [...words, ...lines.slice(0, lesson.dialogue ? 2 : lines.length)];
        expect(piece.reduce((h, b, i) => h + b.height + (i > 0 ? b.gap : 0), 0), lesson.key).toBeLessThan(TEXT.room * 0.75);
        if (lesson.dialogue && words.length > 0) expect(words.at(-1)!.keep, lesson.key).toBe(true);
      }
    }
  });

  it('draws a gap whose line wraps as the dotted line to write on, never as underscores', () => {
    const c = chapters.find((x) => x.practice.gaps.some((g) => g.text.length > 60))!;
    expect(c).toBeDefined();
    const drawn = new Press('a gap that wraps');
    drawn.page();
    const texts: string[] = [];
    const dots: number[] = [];
    const set = drawn.set.bind(drawn);
    drawn.set = (lines, ...rest) => (lines.forEach((l) => l.runs.forEach((r) => texts.push(r.text))), set(lines, ...rest));
    const dotted = drawn.dots.bind(drawn);
    drawn.dots = (x, y, w, color) => (dots.push(w), dotted(x, y, w, color));
    const blocks = chapterBlocks(drawn, c, places);
    const from = blocks.findIndex((b) => b.anchor === `${c.number}:practice`);
    for (const b of blocks.slice(from)) b.draw(100);
    expect(texts.filter((t) => t.includes('__'))).toEqual([]);
    // every gap has its dotted line, wrapped or not, about as wide as the others
    expect(dots.filter((w) => w >= 38 && w <= 44).length).toBeGreaterThanOrEqual(c.practice.gaps.length);
  });

  it('sets the piece a grammar note marks in the chapter’s colour on a tint of it, apart from the bold around it', () => {
    const hue = HUES.light.blue;
    expect(noteSpans(parseInline('**Ez baş ==im==.** I am well.'), hue)).toEqual([
      { text: 'Ez baş ', font: 'semi' },
      { text: 'im', font: 'semi', color: hue.deep, back: hue.wash },
      { text: '.', font: 'semi' },
      { text: ' I am well.' },
    ]);
  });

  it('names a tip’s speaker as Arabic and Soranî write the name, and leaves the rest of the note as its translation has it', () => {
    const said = parseInline('**Hevalo:** *Baran* هو المطر، واسم حمو أيضًا: **Ez Hevalo me.** أنا Hevalo.');
    const text = (lang: 'ar' | 'ckb'): string[] => speakerNamed(said, wordingFor(lang)).map((s) => s.text);
    expect(text('ar')).toEqual(['هيفالو:', ...said.slice(1).map((s) => s.text)]);
    expect(text('ckb')[0]).toBe('هەڤالۆ:');
    expect(speakerNamed(said, ENGLISH)).toEqual(said);
    expect(speakerNamed(said, wordingFor('tr'))).toEqual(said);
    // a bold opening that is not a name, or a Kurdish example, stays as it is
    expect(speakerNamed(parseInline('**Ez:** أنا'), wordingFor('ar'))[0]!.text).toBe('Ez:');
    expect(speakerNamed(parseInline('**Ez Hevalo me.** أنا'), wordingFor('ar'))[0]!.text).toBe('Ez Hevalo me.');
  });

  it('shows none of the answers to “Name the pictures” among the chapter’s pictures at its end', () => {
    let shown = 0;
    for (const c of chapters) {
      const asked = new Set(c.practice.pictures.map((p) => p.picture));
      const pictures = chapterPictures(c);
      for (const p of pictures) if (p.picture.kind === 'word') expect(asked.has(p.picture.id), `${c.number}: ${p.ku}`).toBe(false);
      // and never the same drawing twice
      expect(new Set(pictures.map((p) => JSON.stringify(p.picture))).size).toBe(pictures.length);
      shown += pictures.length;
    }
    expect(shown).toBeGreaterThan(0);
  });
});
