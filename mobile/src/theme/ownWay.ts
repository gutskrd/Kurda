import type { StyleProp, TextStyle } from 'react-native';
import { isRtlText } from '@kurda/shared';

/**
 * Words a person wrote are read their own way and stand on their own side, whatever language the app speaks: Soranî
 * from the right in an English app, Kurmancî from the left in an Arabic one. Both phones need to be told the side, and
 * only the words know it, so a style carries this mark (`useDirection().own`) and Text and TextInput (theme/Text.tsx)
 * put the answer in its place.
 */
export const OWN_WAY: TextStyle = { writingDirection: 'auto', textAlign: 'auto' };

const LETTER = /\p{L}/u;
/** What a phone goes by itself: the first letter, also one of a name the words begin with. */
const STARTS_RTL = /^\P{L}*[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}]/u;

/** The way and the side of these words; without a letter in them, the screen's. */
export function ownWay(words: string, screenRtl: boolean): TextStyle {
  const written = LETTER.test(words);
  const rtl = written ? isRtlText(words) : screenRtl;
  // Left to itself a phone reads every paragraph its own way, so it is told only where it would get the words wrong.
  const told = !written || STARTS_RTL.test(words) !== rtl;
  return { writingDirection: told ? (rtl ? 'rtl' : 'ltr') : 'auto', textAlign: rtl ? 'right' : 'left' };
}

/** The style with the mark answered for these words; the very same style where it does not carry it. */
export function withOwnWay(style: StyleProp<TextStyle>, words: () => string, screenRtl: boolean): StyleProp<TextStyle> {
  if (style === OWN_WAY) return ownWay(words(), screenRtl);
  if (!Array.isArray(style)) return style;
  const parts = style as readonly StyleProp<TextStyle>[];
  const answered = parts.map((part) => withOwnWay(part, words, screenRtl));
  return answered.some((part, i) => part !== parts[i]) ? answered : style;
}
