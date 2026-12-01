/**
 * How a lesson's meanings are set: in the learner's lesson language (`meaningLang` on an item, English when absent), so
 * an Arabic or Soranî meaning runs right to left on a screen in Kurmancî, and a screen reader reads it as that language.
 */
import type { TextStyle } from 'react-native';
import { lessonLangDir, type LessonLang } from '@kurda/shared';

export interface MeaningText {
  lang: LessonLang;
  rtl: boolean;
  /** The text's direction, lined up on its own side (the app never mirrors its layout as a whole). */
  style: TextStyle;
}

const RTL: TextStyle = { writingDirection: 'rtl', textAlign: 'right' };
const LTR: TextStyle = { writingDirection: 'ltr', textAlign: 'left' };

export function meaningText(lang: LessonLang | null | undefined): MeaningText {
  const l = lang ?? 'en';
  const rtl = lessonLangDir(l) === 'rtl';
  return { lang: l, rtl, style: rtl ? RTL : LTR };
}
