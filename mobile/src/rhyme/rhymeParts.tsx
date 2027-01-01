import { useCallback, useState } from 'react';
import type { NativeSyntheticEvent, TextInputSelectionChangeEventData } from 'react-native';
import type { Selection } from '@kurda/shared';
import type { Translate } from '../api/errors';
import { shownMeaning, type WordMeanings } from '../wordle/WordAnswer';
import { useReader } from '../games/reader';
import { useBox } from '../theme/useBox';
import { useSteady } from '../theme/useSteady';

/**
 * The rhyme field's typing: a refused word is chosen whole, so the next try replaces it. The choice is set once, right
 * after, because a permanently controlled `selection` makes a React Native caret jump while typing.
 */
export function useRhymeTyping(): {
  onSelectionChange: (e: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => void;
  selection: Selection | undefined;
  chooseAll: (text: string) => void;
} {
  const [place, setPlace] = useState<Selection | undefined>(undefined);
  return {
    onSelectionChange: (e) => {
      if (place && e.nativeEvent.selection.start === place.start && e.nativeEvent.selection.end === place.end) setPlace(undefined);
    },
    selection: place,
    chooseAll: (text) => setPlace({ start: 0, end: text.length }),
  };
}

/** Keeps a word in another script whole and in its own direction inside a sentence in the reader's language. */
function isolated(text: string): string {
  return `⁨${text}⁩`;
}

const DONE: Promise<void> = Promise.resolve();

/**
 * The words of a timed round. The field never waits for the server: a word leaves it at once and is judged while the next
 * is typed, one after another in the order they were sent. Switching the field off meanwhile would put the keyboard away.
 */
export function useRhymeWords(): {
  value: string;
  onChange: (next: string) => void;
  typing: ReturnType<typeof useRhymeTyping>;
  note: string | null;
  /** Words still being judged. */
  waiting: number;
  /** What came of the last word, or nothing. */
  say: (line: string | null) => void;
  /** The word typed, taken out of the field; null when there is none. */
  take: () => string | null;
  /** A word that did not count, back in the field chosen whole, or named in the note when another is being typed. */
  refused: (word: string, why: string) => void;
  /** Does `work` once everything before it is done. */
  inTurn: (work: () => Promise<void>) => Promise<void>;
  clear: () => void;
} {
  const [value, setValue] = useState('');
  const [note, setNote] = useState<string | null>(null);
  // Why an earlier word did not count. It stays while the next is typed, or nobody would see it.
  const [earlier, setEarlier] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(0);
  const typing = useRhymeTyping();
  const last = useBox(DONE);
  const say = (line: string | null): void => {
    setNote(line);
    setEarlier(null);
  };
  const refused = useSteady((word: string, why: string) => {
    if (value.trim() !== '') {
      setNote(null);
      setEarlier(`${isolated(word)}: ${why}`);
      return;
    }
    setValue(word);
    typing.chooseAll(word);
    say(why);
  });
  const inTurn = useCallback(
    (work: () => Promise<void>): Promise<void> => {
      setWaiting((n) => n + 1);
      const turn = last
        .get()
        .then(work)
        .finally(() => setWaiting((n) => n - 1));
      last.set(turn.catch(() => undefined));
      return turn;
    },
    [last],
  );
  return {
    value,
    onChange: (next) => {
      setValue(next);
      setNote(null);
    },
    typing,
    note: note ?? earlier,
    waiting,
    say,
    take: () => {
      const word = value.trim();
      if (!word) return null;
      setValue('');
      say(null);
      return word;
    },
    refused,
    inTurn,
    clear: () => {
      setValue('');
      say(null);
    },
  };
}

/** What the word a round is about means in the reader's language; absent from older servers, when nothing shows. */
export function usePromptMeaning(prompt: string, meanings: WordMeanings | null | undefined): string | null {
  return shownMeaning(meanings, useReader(), prompt);
}

/** The ending a perfect rhyme shares, as a sentence. The page shows it as letters in one colour, a screen reader says it. */
export function promptHelp(ending: string | null | undefined, t: Translate): string | null {
  return ending ? t('games.rhyme.endsIn', { ending: isolated(ending) }) : null;
}

/** A rhyme the player found: quality and points are known for those scored on this screen, not after a reopen. */
export interface FoundRhyme {
  word: string;
  quality: 'perfect' | 'near' | 'none' | null;
  points: number | null;
  /** What one given as a hint means, in the reader's language. */
  meaning?: string | null;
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
