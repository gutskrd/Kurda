import { useEffect, useLayoutEffect, useRef } from 'react';
import type { WritingFont } from '@kurda/shared';
import { haptic } from '../feedback/haptics';
import { playKey, warmTypewriter, type KeySound } from '../feedback/typewriterSounds';

/**
 * The sound and feel of a typewriter while writing in its face. Each change to the words is read as the key that most
 * likely made it (`keystroke`) and heard as that key (feedback/typewriterSounds.ts); the writer's own keys are also
 * felt as a light strike, all but a new line, which the carriage already knocks as it returns (Carriage.tsx). A first
 * line typing itself out is heard more lightly and never felt, since nothing touched the phone. In any other face the
 * writing stays silent and still, as typing does everywhere else in the app.
 */

/** The key a change to the words was most likely made by; a paste, or a word corrected or chosen, is one `paste`. */
export type Keystroke = 'char' | 'space' | 'delete' | 'newline' | 'paste';

export function keystroke(before: string, after: string): Keystroke | null {
  if (before === after) return null;
  // What changed is what lies between the text the two share at the start and at the end.
  const most = Math.min(before.length, after.length);
  let start = 0;
  while (start < most && before[start] === after[start]) start++;
  let end = 0;
  while (end < most - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
  const added = after.slice(start, after.length - end);
  if (!added) return 'delete';
  if (before.length - start - end > 0) return 'paste';
  if (added === '\n') return 'newline';
  if (/^[^\S\n]$/.test(added)) return 'space';
  return [...added].length === 1 ? 'char' : 'paste';
}

/** What each key sounds as: a paste is one strike, not a burst of them. */
const SOUND: Readonly<Record<Keystroke, KeySound>> = { char: 'strike', space: 'space', delete: 'back', newline: 'return', paste: 'strike' };

/** A line typing itself out is heard at about half the writer's own loudness: company, not a performance. */
const TYPED_OUT = 0.5;

/** Whose the changes to the words are. */
export interface WritingHands {
  /** The writing field has the keyboard, so a change is the writer's own; any other (a draft arriving) is not heard. */
  keys: boolean;
  /** A chosen first line is typing itself out (FirstLine.tsx `useTypeOut`). */
  typingOut: boolean;
  /** Which page the words are on: those of another page were not typed as it is turned to. */
  page?: number;
}

export function useTypewriterFeel(text: string, font: WritingFont, { keys, typingOut, page = 0 }: WritingHands): void {
  const typewriter = font === 'typewriter';
  useEffect(() => {
    if (typewriter) warmTypewriter();
  }, [typewriter]);

  const seen = useRef(text);
  const seenPage = useRef(page);
  const wasTypingOut = useRef(typingOut);
  // Before the frame is drawn, so the key sounds as its letter appears.
  useLayoutEffect(() => {
    const before = seen.current;
    seen.current = text;
    // A line's last letter lands as its typing ends, so a line typing a moment ago still counts as typing itself.
    const byItself = typingOut || wasTypingOut.current;
    wasTypingOut.current = typingOut;
    const turned = seenPage.current !== page;
    seenPage.current = page;
    if (turned) return;
    if (!typewriter || !(keys || byItself)) return;
    const stroke = keystroke(before, text);
    if (!stroke) return;
    playKey(SOUND[stroke], byItself ? TYPED_OUT : 1);
    if (!byItself && stroke !== 'newline') haptic('strike');
  }, [text, typewriter, keys, typingOut, page]);
}
