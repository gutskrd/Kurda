/**
 * The Hevalo book as the app reads it (api/src/books): the Kurmanji road told as one story, chapter by chapter, with its
 * words, lines and conversations. Anyone may see what is in it; its pages are for Hevalo+ members.
 */

import type { LessonLang } from './lesson-langs.js';

/** Kurdish with its meaning in the reader's lesson language, and the address of its recording where it has one. */
export interface BookLine {
  ku: string;
  meaning: string | null;
  audio?: string;
}

export interface BookWord extends BookLine {
  /** the word picture the lessons show for it */
  picture: string | null;
}

export interface BookTalkLine extends BookLine {
  /** which part it is; the reader's own has no character */
  speaker: { name: string; character: string | null; learner: boolean };
}

export interface BookLesson {
  key: string;
  titleKu: string;
  title: string;
  /** what happens in it */
  telling: string;
  words: BookWord[];
  /** lines to read aloud */
  lines: BookLine[];
  talk: { title: string | null; lines: BookTalkLine[] } | null;
}

export interface BookPart {
  titleKu: string;
  title: string;
  grammarMd: string;
  lessons: BookLesson[];
}

export interface BookChapter {
  /** the language it explains itself in */
  lang: LessonLang;
  number: number;
  titleKu: string;
  title: string;
  opening: string;
  parts: BookPart[];
  /** the story Hamo tells at the chapter's end; `slug` opens it read aloud among the stories, once it is out there */
  tale: { title: string; slug: string | null; paragraphs: BookLine[]; words: BookLine[] } | null;
}

/** What stands behind the chapters. */
export interface BookBack {
  lang: LessonLang;
  months: BookLine[];
  numbers: Array<{ n: number; ku: string; audio?: string }>;
  littleWords: BookLine[];
}

/** GET /books/road: what is in the book, and whether it is open to the one asking. */
export interface BookContents {
  open: boolean;
  chapters: Array<{ number: number; titleKu: string; title: string }>;
}
