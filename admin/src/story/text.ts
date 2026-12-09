/** Facts about a story's text as the reader and the audio studio will cut it, and the labels the editor shows for them. */
import {
  APP_LOCALES,
  LESSON_AUDIO_TEXT_MAX,
  MIN_QUESTION_BANK,
  QUESTION_COUNTS_BY_LENGTH,
  STORY_SENTENCE_SOFT_MAX,
  STORY_WORD_BANDS,
  countStoryWords,
  glossSpans,
  lengthMinutes,
  normalizeKurdish,
  readingMinutes,
  storyAudioSentences,
  storyHeadingTitle,
  storyLengthFor,
  storyParagraphs,
  storySections,
  storySentences,
  type StoryDialect,
  type StoryLength,
  type StorySection,
} from '@kurda/shared';
import { glossEntry, tidyBody, type GlossRow, type StoryForm } from './form';
import { LENGTH_NAME } from './model';

export interface SentenceFacts {
  text: string;
  /** Counted the way the audio studio counts a text it will record. */
  chars: number;
  /** Said aloud in the reader and listed in the audio studio (not a lone "* * *"). */
  recordable: boolean;
  /** Past STORY_SENTENCE_SOFT_MAX: may not fit one 15-second recording. */
  long: boolean;
  /** Past LESSON_AUDIO_TEXT_MAX: no recording can hold it. */
  tooLong: boolean;
}

export interface ParagraphFacts {
  text: string;
  words: number;
  sentences: SentenceFacts[];
  /** The title, when the paragraph is a section heading ("## …"); null for text. */
  heading: string | null;
}

export interface TextFacts {
  words: number;
  /** Null when the count is in no band (or there is no text). */
  length: StoryLength | null;
  /** Estimated, as learners are shown it ("~2 min"). */
  minutes: number;
  paragraphs: ParagraphFacts[];
  /** One per heading; the paragraphs before the first are the introduction. */
  sections: StorySection[];
}

/** Words, length, minutes and every paragraph's sentences, as the reader will cut them. */
export function textFacts(dialect: StoryDialect, body: string): TextFacts {
  const words = countStoryWords(body);
  const paragraphs = storyParagraphs(body).map((text) => {
    const recordable = new Set(storyAudioSentences(text));
    return {
      text,
      words: countStoryWords(text),
      heading: storyHeadingTitle(text),
      sentences: storySentences(text).map((s) => {
        const chars = normalizeKurdish(s).length;
        return {
          text: s,
          chars,
          recordable: recordable.has(s),
          long: chars > STORY_SENTENCE_SOFT_MAX,
          tooLong: chars > LESSON_AUDIO_TEXT_MAX,
        };
      }),
    };
  });
  return {
    words,
    length: paragraphs.length > 0 ? storyLengthFor(dialect, words) : null,
    minutes: readingMinutes(dialect, words),
    paragraphs,
    sections: storySections(paragraphs.map((p) => p.text)),
  };
}

/** "Short · 60–120 words · 1–2 min", for a variety's bands. */
export function bandLabel(dialect: StoryDialect, length: StoryLength): string {
  const band = STORY_WORD_BANDS[dialect][length];
  const minutes = lengthMinutes(dialect, length);
  const time = minutes.min === minutes.max ? `${minutes.min} min` : `${minutes.min}–${minutes.max} min`;
  return `${LENGTH_NAME[length]} · ${band.min}–${band.max} words · ${time}`;
}

/** The first words of a text, for a picker that cannot show all of it. */
export function opening(text: string, max = 60): string {
  const t = text.trim();
  return t.length > max ? `${t.slice(0, max).trimEnd()}…` : t;
}

/** In which paragraphs (0-based) the reader will mark each glossary row — empty when it will not. */
export function glossPlaces(form: Pick<StoryForm, 'body' | 'glossary'>): number[][] {
  const entries = form.glossary.map(glossEntry);
  const places: number[][] = entries.map(() => []);
  storyParagraphs(tidyBody(form.body)).forEach((paragraph, p) => {
    for (const span of glossSpans(paragraph, entries)) {
      const g = entries.indexOf(span.entry);
      if (g >= 0) places[g]!.push(p);
    }
  });
  return places;
}

/** Interface languages a gloss row can still add a meaning in (English is its own field). */
export function glossLocalesLeft(row: GlossRow): Array<{ code: string; name: string }> {
  return APP_LOCALES.filter((l) => l.code !== 'en' && !row.extra.some((e) => e.locale === l.code)).map((l) => ({
    code: l.code,
    name: l.englishName,
  }));
}

/** Two spellings of a glossary term that the dictionary match treats as one word. */
export function sameTerm(a: string, b: string): boolean {
  return a.normalize('NFC').trim().toLowerCase() === b.normalize('NFC').trim().toLowerCase();
}

/** "gist 1 · detail 7 · vocabulary 2", in the order kinds are listed. */
export function kindTally(questions: ReadonlyArray<{ kind: string }>): Array<{ kind: string; count: number }> {
  const counts = new Map<string, number>();
  for (const q of questions) counts.set(q.kind, (counts.get(q.kind) ?? 0) + 1);
  return [...counts].map(([kind, count]) => ({ kind, count }));
}

/** What a story of this length must carry, and what a game on it may ask. */
export function bankNeeds(length: StoryLength | null): { min: number; counts: readonly number[] } | null {
  return length ? { min: MIN_QUESTION_BANK[length], counts: QUESTION_COUNTS_BY_LENGTH[length] } : null;
}
