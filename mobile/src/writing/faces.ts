import { useEffect, useState } from 'react';
import { PixelRatio, type TextStyle } from 'react-native';
import { DEFAULT_WRITING_FONT, writingFace, type LetterPaper, type WritingFont } from '@kurda/shared';
import type { TranslationKey } from '../i18n/translations';
import { ARABIC } from '../theme/Text';
import { typography } from '../theme/tokens';
import { facesLoaded, loadWritingFaces } from './faceFiles';

/**
 * The faces a letter or a post is written in (shared writing-fonts.ts), as the phone sets them. This is the one place
 * the app names a face other than its own, so the design rules allow a face here alone: everything else asks
 * `faceStyle` for the type of a piece of writing.
 *
 * Writing sits on a sheet's rules, so a face drawn larger than the app's keeps the same line height: only the letters
 * grow. The app's own face sets Arabic script a little larger, as theme/Text does for every word, since its letters
 * stand smaller than Latin ones; the writing faces carry their own measure (`scale`).
 */

/** Each face by name, for screen readers and the face chips. */
export const FONT_NAME: Readonly<Record<WritingFont, TranslationKey>> = {
  clean: 'writing.font.clean',
  typewriter: 'writing.font.typewriter',
  hand: 'writing.font.hand',
  book: 'writing.font.book',
};

const ARABIC_LETTER = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

/** Whether a text holds any Arabic-script letter, so it is set in a face's Arabic-script half. */
export function hasArabic(text: string): boolean {
  return ARABIC_LETTER.test(text);
}

/** Each face is carried in one weight. Asked for a bolder one, Android sets the words in the phone's own face instead. */
const carried = (family: string): { fontFamily: string; fontWeight: 'normal' } => ({ fontFamily: family, fontWeight: 'normal' });

/**
 * The type `text` is set in when written in `font`, at the app face's `size` and a `lineHeight` that does not change
 * with the face. Pass the words themselves, or for an empty field what it will hold (its placeholder), so the face's
 * half for that script is chosen.
 */
export function faceStyle(font: WritingFont | null | undefined, text: string, size: number, lineHeight: number = Math.round(size * 1.3)): TextStyle {
  const face = writingFace(font, text);
  const fontSize = face ? size * face.scale : hasArabic(text) ? size * ARABIC.size : size;
  return { ...(face ? carried(face.family) : { fontFamily: typography.fontFamily }), fontSize, lineHeight, includeFontPadding: false };
}

/**
 * A share of the letters' size, up to a whole pixel. Android draws past the last line only while this room and the words add up
 * to the view's height exactly, and rounds the room down: a size that a float brings back as a hair under its whole pixel is
 * taken one step up, and no further, for the layout gives anything over a whole pixel another one.
 */
function pixels(size: number, share: number): number {
  const dots = Math.fround(PixelRatio.get());
  const whole = Math.ceil(size * share * dots);
  let room = Math.fround(whole / dots);
  while (Math.fround(room * dots) < whole) room = Math.fround(room * (1 + 1e-7));
  return room;
}

/** How far a face's letters may reach over their first line, as the hat of a handwritten Ê does, and under their last, as a j's tail and most of all a handwritten ع does. */
export const overFirstLine = (size: number): number => pixels(size, 0.34);
export const underLastLine = (size: number): number => pixels(size, 0.36);

/** Room for both round words of this size, which a phone would otherwise cut at the words' own box. It takes no place. */
export function pastLines(size: number): Pick<TextStyle, 'paddingTop' | 'marginTop' | 'paddingBottom' | 'marginBottom'> {
  const [over, under] = [overFirstLine(size), underLastLine(size)];
  return { paddingTop: over, marginTop: -over, paddingBottom: under, marginBottom: -under };
}

/** What a strip behind words of this size keeps over and under them: a hand's Arabic-script letters hang furthest past their line, and must not leave it. */
export function stripRoom(font: WritingFont | null | undefined, text: string, size: number): Pick<TextStyle, 'paddingTop' | 'paddingBottom'> {
  const [over, under] = font === 'hand' && hasArabic(text) ? [0.26, 0.42] : [0.16, 0.16];
  return { paddingTop: size * over, paddingBottom: size * under };
}

/** Only the family, for a surface with its own sizes (the home-screen widget); none for the app's face. */
export function faceFamily(font: WritingFont | null | undefined, text: string): { fontFamily?: string; fontWeight?: 'normal' } {
  const face = writingFace(font, text);
  return face ? carried(face.family) : {};
}

/** The face a paper is written in. */
export const fontOf = (paper: Pick<LetterPaper, 'font'> | null | undefined): WritingFont => paper?.font ?? DEFAULT_WRITING_FONT;

/** A paper in another face; the app's own face is kept as none, as the server keeps it. */
export function withFont<P extends LetterPaper>(paper: P, font: WritingFont): P {
  const next: P = { ...paper, font };
  if (font === DEFAULT_WRITING_FONT) delete next.font;
  return next;
}

/**
 * Whether the faces can be drawn yet. On a phone they are part of the app and always can; the web preview loads
 * them once, and a screen measuring writing (the caret) measures again when they arrive.
 */
export function useWritingFaces(): boolean {
  const [ready, setReady] = useState(facesLoaded);
  useEffect(() => {
    if (ready) return;
    let live = true;
    void loadWritingFaces().then(() => {
      if (live) setReady(true);
    });
    return () => {
      live = false;
    };
  }, [ready]);
  return ready;
}
