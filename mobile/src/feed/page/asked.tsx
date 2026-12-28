import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { fitWords, mentionInk, paperColors, paperPrintRoom, type LetterPaper, type PostPollView, type WordsFit } from '@kurda/shared';
import { useNamesTouch } from '../../social/MentionText';
import { spacing } from '../../theme/tokens';
import { fontOf } from '../../writing/faces';
import { pollTall, type PollSize } from '../PollBlock';
import { PaperArt, SetWords, linesUnder, settleWords, useLaid, type WordsLaid, type WordsRoom } from '../PaperPage';

/**
 * A page of Home that asks something: the question on its writer's paper, in their hand and as large as what answers it
 * leaves room for, and right under it the poll, or the post it speaks of. The two stand together in the middle of what
 * is free, so where the answers stand is known only once the question is set.
 */

const APART = spacing.ml;

export interface AskedPage {
  paper: LetterPaper;
  title?: string | null;
  text?: string | null;
  width: number;
  height: number;
  head: number;
  bed: number;
  room: WordsRoom;
  /** How tall what stands under the words is. */
  under: number;
  most: number;
  least: number;
}

export interface SettledAsk {
  fit: WordsFit;
  /** Where what is free begins, how tall it is, and how much of it is the words'. */
  top: number;
  free: number;
  room: number;
  apart: number;
}

const NOTHING: SettledAsk = { fit: fitWords({ text: '', width: 1, height: 1, most: 1, least: 1 }), top: 0, free: 0, room: 0, apart: 0 };

/** The question set over its answers, clear of what is printed on the paper; nothing for a page that asks nothing. */
export function settleAsk(page: AskedPage | null): SettledAsk {
  if (!page) return NOTHING;
  const { paper, width, height, bed, room, under } = page;
  const apart = page.title || page.text ? APART : 0;
  const foot = Math.max(room.bottom, bed + paperPrintRoom(paper, width).foot);
  const { fit, top, bottom } = settleWords({ ...page, room: { ...room, bottom: foot + under + apart } });
  return { fit, top, free: height - top - foot, room: height - top - bottom, apart };
}

export interface PollRoom {
  /** How tall what stands under the question is. */
  under: number;
  size: PollSize;
  /** The question does not fit whole over it. */
  shortened: boolean;
}

/**
 * How a poll stands under its question: closer where that lets the question be read whole, and with a line of each choice
 * where even that is too tall for the phone. `more` is the room a button to read on takes, `after` what stands under the poll.
 */
export function settlePoll({ poll, foot, letters, after = 0, more, page }: { poll: Pick<PostPollView, 'choices'>; foot: string; letters: number; after?: number; more: number; page: Omit<AskedPage, 'under'> }): PollRoom {
  const { room, width, bed, least } = page;
  const wide = width - room.left - room.right;
  const tall = (size: PollSize): number => pollTall(poll.choices.map((c) => c.text), foot, { width: wide, letters, size }) + after;
  const whole = (under: number, more = 0): SettledAsk => settleAsk({ ...page, bed: bed + more, room: { ...room, bottom: room.bottom + more }, under });
  const size = (['roomy', 'tight'] as const).find((s) => !whole(tall(s)).fit.cut);
  if (size) return { under: tall(size), size, shortened: false };
  const last = whole(tall('tight'), more).room >= least * 1.5 ? 'tight' : 'short';
  return { under: tall(last), size: last, shortened: true };
}

interface AskPlace {
  /** Where the words begin, and where what is under them does. */
  words: number;
  answers: number;
  lines: ReturnType<typeof linesUnder>;
  onLaid: (laid: WordsLaid) => void;
}

/** Where the question and its answers stand, once the words have told how tall they came out. */
export function useAsked({ fit, top, free, apart }: SettledAsk, under: number, titled: boolean): AskPlace {
  const [laid, tell] = useLaid(fit, titled);
  const said = apart > 0 ? laid.height : 0;
  const words = top + Math.max(0, (free - said - apart - under) / 2);
  const { step, from, above } = linesUnder(words + laid.text, laid, titled);
  const lines = useMemo(() => ({ step, from, above }), [step, from, above]);
  return { words, answers: words + said + apart, lines, onLaid: tell };
}

export const AskedOnPaper = memo(function AskedOnPaper({
  page,
  settled,
  words,
  lines,
  onLaid,
  rail,
  mirrored,
}: {
  page: AskedPage;
  settled: SettledAsk;
  rail: number;
  mirrored: boolean;
} & Pick<AskPlace, 'words' | 'lines' | 'onLaid'>): React.JSX.Element {
  const { paper, title, text, width, height, head, bed, room } = page;
  const touch = useNamesTouch();
  return (
    <View style={{ width, height }}>
      <PaperArt paper={paper} width={width} height={height} lines={lines} top={head} bed={bed} rail={rail} mirrored={mirrored} />
      {title || text ? (
        <View style={[styles.words, { left: room.left, right: room.right, top: words, height: settled.room }]} pointerEvents={touch}>
          <SetWords title={title} text={text} fit={settled.fit} ink={paperColors(paper).ink} names={mentionInk(paper)} font={fontOf(paper)} room={settled.room} onLaid={onLaid} />
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  words: { position: 'absolute', overflow: 'hidden' },
});
