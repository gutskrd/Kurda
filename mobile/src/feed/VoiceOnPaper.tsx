import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { VOICE_BARS, paperColors, paperPrintRoom, type LetterPaper, type PostVoice } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import { VoicePlayer, barsPath } from '../library/VoicePlayer';
import { clock } from '../library/types';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { Text } from '../theme/Text';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { WordsOnPaper, inkOver } from './PaperPage';

/** A post that is only its writer's voice: the voice on the post's paper, to play on a wall, or as a mark on a small tile. */

/** What the voice needs of the sheet, with air above and below, over what is printed at its head and foot. */
const ROOM = 284;

export function VoiceOnPaper({ voice, paper }: { voice: PostVoice; paper: LetterPaper }): React.JSX.Element {
  const dir = useDirection();
  const [width, setWidth] = useState(0);
  const { head, foot } = paperPrintRoom(paper, width || ROOM);
  const height = Math.round(ROOM + head + foot);
  return (
    <View style={[styles.sheet, { height }]} onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))} testID="voice-paper">
      {width > 0 ? (
        <View style={StyleSheet.absoluteFill} {...decorative()}>
          <WordsOnPaper paper={paper} title={null} text={null} width={width} height={height} mirrored={dir.rtl} room={NONE} most={typography.sizes.title} least={typography.sizes.text} />
        </View>
      ) : null}
      <View style={[styles.middle, { top: head, bottom: foot }]} pointerEvents="box-none">
        <VoicePlayer voice={voice} look={{ ink: inkOver(paper), glyph: paperColors(paper).sheet }} large />
      </View>
    </View>
  );
}

/** The same, too small to press: a round mark, the bars and how long it runs, between what is printed at the paper's head and foot. */
export function VoiceMark({
  voice,
  ink,
  paper,
  size,
  foot,
}: {
  voice: PostVoice;
  ink: string;
  paper: LetterPaper;
  size: { width: number; height: number };
  /** Room kept at the foot for what stands over the art there. */
  foot: number;
}): React.JSX.Element {
  const { digits } = useI18n();
  const print = paperPrintRoom(paper, size.width);
  const [top, bottom] = [print.head, Math.max(foot, print.foot)];
  const wide = Math.round(size.width * 0.66);
  const gap = size.width < SMALL_TILE ? spacing.xs : spacing.sm;
  const free = size.height - top - bottom - TALL - TIME - 2 * gap;
  const round = Math.round(Math.max(LEAST_ROUND, Math.min(MOST_ROUND, size.width * 0.28, free - spacing.sm)));
  const path = useMemo(() => barsPath(voice.bars || '2'.repeat(VOICE_BARS), wide, TALL), [voice.bars, wide]);
  return (
    <View style={[styles.mark, { top, bottom, gap }]} pointerEvents="none" {...decorative()} testID="voice-mark">
      <View style={[styles.round, { width: round, height: round, backgroundColor: ink }]}>
        <Icon name="audio-play" size={Math.round(round * 0.44)} color={paperColors(paper).sheet} />
      </View>
      <Svg width={wide} height={TALL}>
        <Path d={path.d} stroke={ink} strokeWidth={path.thick} strokeLinecap="round" fill="none" />
      </Svg>
      <Text maxFontSizeMultiplier={fontScaleCap.fixedBox} style={[styles.time, { color: ink }]}>
        {digits(clock(voice.ms / 1000))}
      </Text>
    </View>
  );
}

/** The bars, and the line that says how long. */
const TALL = 26;
const TIME = 21;
const SMALL_TILE = 150;
const LEAST_ROUND = 20;
const MOST_ROUND = 56;
const NONE = { top: 0, bottom: 0, left: 0, right: 0 };

const styles = StyleSheet.create({
  sheet: { width: '100%', borderRadius: radii.xs, overflow: 'hidden' },
  middle: { position: 'absolute', left: 0, right: 0, justifyContent: 'center', paddingHorizontal: spacing.xl },
  mark: { position: 'absolute', left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  round: { borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  time: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
});
