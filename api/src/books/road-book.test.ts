import { describe, expect, it } from 'vitest';
import { conversationLineKey, LESSON_LANGS, lessonAudioKey, type BookChapter } from '@kurda/shared';
import { lessonCatalogue } from '../content/lesson-i18n.js';
import { bookBack, bookChapter, bookChapters, bookOwnTexts, handPicked } from './road-book.js';
import { bookStrings } from './words.js';

const silent = async (): Promise<ReadonlyMap<string, string>> => new Map();
const NUMBERS = Array.from({ length: 12 }, (_, i) => i + 1);
const chapters = await Promise.all(NUMBERS.map(async (n) => (await bookChapter('en', n, silent))!));
const lessonsOf = (c: BookChapter) => c.parts.flatMap((p) => p.lessons);

/** Every text of a chapter that is said in the reader's language, but for the story, which brings its own. */
const said = (c: BookChapter): string[] => [
  c.title,
  c.opening,
  ...c.parts.flatMap((p) => [p.title, p.grammarMd]),
  ...lessonsOf(c).flatMap((l) => [l.title, l.telling, ...[...l.words, ...l.lines, ...(l.talk?.lines ?? [])].flatMap((x) => (x.meaning ? [x.meaning] : []))]),
];

describe('the Hevalo book', () => {
  it.each(chapters.map((c) => [c.number, c] as const))('tells chapter %i whole: every lesson, what each line means, and the story at its end', (_n, chapter) => {
    expect(chapter.opening).not.toBe('');
    expect(lessonsOf(chapter).length).toBeGreaterThan(8);
    for (const lesson of lessonsOf(chapter)) {
      expect(lesson.telling, lesson.key).not.toBe('');
      expect(lesson.words.length + lesson.lines.length + (lesson.talk?.lines.length ?? 0), lesson.key).toBeGreaterThan(0);
      for (const line of [...lesson.words, ...lesson.lines, ...(lesson.talk?.lines ?? [])]) expect(line.meaning, line.ku).toBeTruthy();
    }
    expect(chapter.tale?.paragraphs.length).toBeGreaterThan(1);
    expect(chapter.tale?.paragraphs.every((p) => p.meaning)).toBe(true);
  });

  it('gives no line of a chapter twice, but for its review steps', () => {
    const again = new Set(handPicked().map((l) => l.lesson));
    for (const chapter of chapters) {
      const lines = lessonsOf(chapter).flatMap((l) => (again.has(l.key) ? [] : l.lines.map((x) => x.ku)));
      expect(lines, `chapter ${chapter.number}`).toEqual([...new Set(lines)]);
    }
  });

  it('knows what every line picked by hand means, as the lessons write it', () => {
    expect(handPicked().filter((l) => l.meaning === null).map((l) => l.ku)).toEqual([]);
  });

  it.each(LESSON_LANGS.filter((l) => l !== 'en'))('says everything in %s', async (lang) => {
    const own = bookStrings(lang);
    const course = lessonCatalogue(lang)!.strings;
    const back = await bookBack('en', silent);
    const texts = [...bookOwnTexts(), ...chapters.flatMap(said), ...[...back.months, ...back.littleWords].map((w) => w.meaning!)];
    expect([...new Set(texts)].filter((t) => !own[t] && !course.get(t))).toEqual([]);
    const shown = (await bookChapter(lang, 1, silent))!;
    expect(shown.lang).toBe(lang);
    expect(shown.opening).not.toBe(chapters[0]!.opening);
  });

  it('plays a conversation’s line as it was recorded there, and elsewhere the line’s own recording', async () => {
    const at = lessonsOf(chapters[0]!).find((l) => l.talk)!;
    const line = at.talk!.lines[0]!;
    const asked: string[] = [];
    await bookChapter('en', 1, async (keys) => (asked.push(...keys), new Map()));
    const inTalk = asked.find((k) => k !== lessonAudioKey(line.ku) && k.includes(lessonAudioKey(line.ku)) && k !== conversationLineKey('', 0, line.ku))!;
    const both = await bookChapter('en', 1, async () => new Map([[inTalk, 'talk'], [lessonAudioKey(line.ku), 'line']]));
    expect(lessonsOf(both!).find((l) => l.key === at.key)!.talk!.lines[0]!.audio).toBe('talk');
    const plain = await bookChapter('en', 1, async () => new Map([[lessonAudioKey(line.ku), 'line']]));
    expect(lessonsOf(plain!).find((l) => l.key === at.key)!.talk!.lines[0]!.audio).toBe('line');
  });

  it('lists only the chapters that are out, and has none beyond the road’s', async () => {
    expect(bookChapters('en', new Set([1, 3])).map((c) => c.number)).toEqual([1, 3]);
    expect(await bookChapter('en', 13, silent)).toBeNull();
  });
});
