import { useRef, useState } from 'react';
import { StyleSheet, type NativeSyntheticEvent, type TextInputSelectionChangeEventData } from 'react-native';
import { insertAtSelection, type Selection } from '@kurda/shared';
import { Text } from '../theme/Text';
import { typography } from '../theme/tokens';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { shownMeaning, type WordMeanings } from '../wordle/WordAnswer';
import { useReader } from '../games/reader';

/**
 * The rhyme field's typing: a letter from the key bar goes in at the caret, and a refused word is chosen whole so the
 * next try replaces it. The caret is set once, right after, because a permanently controlled `selection` makes a
 * React Native caret jump while typing (lesson/components/KurdishAnswerInput.tsx does the same).
 */
export function useRhymeTyping(
  value: string,
  onChange: (next: string) => void,
): {
  onSelectionChange: (e: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => void;
  selection: Selection | undefined;
  typeKey: (letter: string) => void;
  chooseAll: (text: string) => void;
} {
  const selection = useRef<Selection>({ start: value.length, end: value.length });
  const [place, setPlace] = useState<Selection | undefined>(undefined);
  return {
    onSelectionChange: (e) => {
      selection.current = e.nativeEvent.selection;
      if (place && e.nativeEvent.selection.start === place.start && e.nativeEvent.selection.end === place.end) setPlace(undefined);
    },
    selection: place,
    typeKey: (letter) => {
      const { text, caret } = insertAtSelection(value, selection.current, letter);
      selection.current = { start: caret, end: caret };
      onChange(text);
      setPlace({ start: caret, end: caret });
    },
    chooseAll: (text) => {
      selection.current = { start: 0, end: text.length };
      setPlace({ start: 0, end: text.length });
    },
  };
}

/** Keeps a word in another script whole and in its own direction inside a sentence in the reader's language. */
function isolated(text: string): string {
  return `⁨${text}⁩`;
}

/**
 * Under the word a round is about: what it means in the reader's language, and the ending a perfect rhyme shares. Both
 * come from the server and are absent from older ones, when nothing shows.
 */
export function PromptHelp({
  prompt,
  meanings,
  ending,
  ink,
  soft,
}: {
  prompt: string;
  meanings?: WordMeanings | null;
  ending?: string | null;
  /** The meaning's colour, and the quieter one for the ending, for the surface the prompt is on. */
  ink: string;
  soft: string;
}): React.JSX.Element | null {
  const { t } = useI18n();
  const reader = useReader();
  const dir = useDirection();
  const meaning = shownMeaning(meanings, reader, prompt);
  if (!meaning && !ending) return null;
  return (
    <>
      {meaning ? (
        <Text style={[styles.meaning, dir.text, { color: ink }]} testID="rhyme-prompt-meaning">
          {meaning}
        </Text>
      ) : null}
      {ending ? <Text style={[styles.ending, dir.text, { color: soft }]}>{t('games.rhyme.endsIn', { ending: isolated(ending) })}</Text> : null}
    </>
  );
}

const styles = StyleSheet.create({
  meaning: { fontSize: typography.sizes.text, lineHeight: 21 },
  ending: { fontSize: typography.sizes.text, lineHeight: 21 },
});

/** A rhyme the player found: quality and points are known for those scored on this screen, not after a reopen. */
export interface FoundRhyme {
  word: string;
  quality: 'perfect' | 'near' | 'none' | null;
  points: number | null;
}

/**
 * The player's rhymes, newest first. The server keeps the words themselves (`me.usedWords`), so reopening a match loses
 * none of them; the points scored on this screen are kept beside them.
 */
export function foundRhymes(usedWords: readonly string[] | undefined, scored: readonly FoundRhyme[]): FoundRhyme[] {
  const known = new Map(scored.map((f) => [f.word, f]));
  const words = usedWords ?? [];
  const list: FoundRhyme[] = scored.filter((f) => !words.includes(f.word));
  for (const word of [...words].reverse()) list.push(known.get(word) ?? { word, quality: null, points: null });
  return list;
}
