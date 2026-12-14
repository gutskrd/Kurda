/**
 * The name a downloaded Hevalo book carries, the same whether the server sends it (api/src/books) or an app saves it: one
 * chapter or the whole road, and the edition's language unless it is English, so a reader can keep two side by side.
 */
import type { LessonLang } from './lesson-langs.js';

export function roadBookFileName(lang: LessonLang, chapters: readonly number[]): string {
  const edition = lang === 'en' ? '' : `-${lang}`;
  return chapters.length === 1 ? `Reya-Kurmanci-Bes-${chapters[0]}${edition}.pdf` : `Reya-Kurmanci-Pirtuka-Hevalo${edition}.pdf`;
}
