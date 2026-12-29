import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { paperColors, paperPrintRoom, type LetterPaper } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { radii, spacing, typography } from '../theme/tokens';
import { WordsOnPaper, inkOver } from './PaperPage';
import type { Speaker } from './voice/speakers';
import { VoiceFace } from './voice/VoiceFace';

/** A post that is only what is said on it: the picture of whoever speaks on the post's paper, or a mark on a small tile. */

/** What the picture needs of the sheet, with the round that swells, over what is printed at the sheet's head and foot. */
const ROOM = 284;
const ROOM_FRIENDS = 340;

export function VoiceOnPaper({ speakers, paper, byItself }: { speakers: readonly Speaker[]; paper: LetterPaper; byItself: boolean }): React.JSX.Element {
  const dir = useDirection();
  const [width, setWidth] = useState(0);
  const { head, foot } = paperPrintRoom(paper, width || ROOM);
  const room = speakers.length > 1 ? ROOM_FRIENDS : ROOM;
  const height = Math.round(room + head + foot);
  return (
    <View style={[styles.sheet, { height }]} onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))} testID="voice-paper">
      {width > 0 ? (
        <View style={StyleSheet.absoluteFill} {...decorative()}>
          <WordsOnPaper paper={paper} title={null} text={null} width={width} height={height} mirrored={dir.rtl} room={NONE} most={typography.sizes.title} least={typography.sizes.text} />
        </View>
      ) : null}
      <View style={[styles.middle, { top: head, bottom: foot }]} pointerEvents="box-none">
        <VoiceFace speakers={speakers} look={{ ink: inkOver(paper), glyph: paperColors(paper).sheet }} room={room} byItself={byItself} />
      </View>
    </View>
  );
}

/** The same, too small to press: a loudspeaker with its two rounds, between what is printed at the paper's head and foot. */
export function VoiceMark({
  ink,
  paper,
  size,
  foot,
}: {
  ink: string;
  paper: LetterPaper;
  size: { width: number; height: number };
  /** Room kept at the foot for what stands over the art there. */
  foot: number;
}): React.JSX.Element {
  const print = paperPrintRoom(paper, size.width);
  const [top, bottom] = [print.head, Math.max(foot, print.foot)];
  const disc = Math.round(Math.max(LEAST_DISC, Math.min(MOST_DISC, size.width * 0.3, (size.height - top - bottom) / 1.7)));
  const round = (by: number, opacity: number): React.JSX.Element => {
    const wide = Math.round(disc * by);
    return <View style={[styles.round, { width: wide, height: wide, backgroundColor: ink, opacity }]} />;
  };
  return (
    <View style={[styles.mark, { top, bottom }]} pointerEvents="none" {...decorative()} testID="voice-mark">
      {round(1.64, 0.08)}
      {round(1.32, 0.12)}
      {round(1, 1)}
      <Icon name="speaker-high" size={Math.round(disc * 0.48)} color={paperColors(paper).sheet} />
    </View>
  );
}

const LEAST_DISC = 24;
const MOST_DISC = 64;
const NONE = { top: 0, bottom: 0, left: 0, right: 0 };

const styles = StyleSheet.create({
  sheet: { width: '100%', borderRadius: radii.xs, overflow: 'hidden' },
  middle: { position: 'absolute', left: 0, right: 0, justifyContent: 'center', paddingHorizontal: spacing.xl },
  mark: { position: 'absolute', left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  round: { position: 'absolute', borderRadius: radii.pill },
});
