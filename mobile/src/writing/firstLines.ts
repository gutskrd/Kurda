import type { TranslationKey } from '../i18n/translations';
import type { CourseScript } from '../learn/courseDialect';

/**
 * First lines to offer someone facing an empty page, in the Kurdish they are learning. Every Kurmancî line is taught
 * in the first units of the Kurmanji Road (api/content/lessons/road, units 1 and 3); the Soranî lines are the same
 * phrases as the course gives them in Soranî (road/i18n/ckb.json). Each has its meaning in the catalogues, shown to a
 * reader whose language is not the line's own.
 */

export interface FirstLine {
  line: string;
  meaning: TranslationKey;
}

export const FIRST_LINES: Readonly<Record<CourseScript, readonly FirstLine[]>> = {
  kmr: [
    { line: 'Silav! Tu çawa yî?', meaning: 'writing.firstLine.meaning.hello' },
    { line: 'Roj baş! Tu çawa yî?', meaning: 'writing.firstLine.meaning.morning' },
    { line: 'Îro roj xweş e.', meaning: 'writing.firstLine.meaning.day' },
    { line: 'Gelek spas!', meaning: 'writing.firstLine.meaning.thanks' },
  ],
  ckb: [
    { line: 'سڵاو! چۆنیت؟', meaning: 'writing.firstLine.meaning.hello' },
    { line: 'بەیانی باش! چۆنیت؟', meaning: 'writing.firstLine.meaning.morning' },
    { line: 'ئەمڕۆ ڕۆژێکی خۆشە.', meaning: 'writing.firstLine.meaning.day' },
    { line: 'زۆر سوپاس!', meaning: 'writing.firstLine.meaning.thanks' },
  ],
};

/**
 * The pause before each letter of a line typed out for the writer, in ms: a calm typewriter's pace, a beat longer
 * after a word or a sentence ends, and never two keys in exactly the same rhythm.
 */
export function typingPace(line: string): number[] {
  const letters = [...line];
  return letters.map((ch, i) => {
    const prev = letters[i - 1] ?? '';
    const lilt = ((ch.codePointAt(0) ?? 0) % 5) * 9;
    if (/[.!?؟]/.test(prev)) return 220 + lilt;
    if (prev === ' ' || prev === ',' || prev === '،') return 120 + lilt;
    return 62 + lilt;
  });
}
