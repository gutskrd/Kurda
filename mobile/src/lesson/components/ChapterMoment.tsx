import { useEffect, useEffectEvent, useRef } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, View, useWindowDimensions } from 'react-native';
import { ROJ_H, ROJ_W, ROJ_ROAD_TITLE, type ChapterDone } from '@kurda/shared';
import { useCelebrationHold } from '../../badges/BadgeCelebrationHost';
import { useI18n } from '../../i18n/I18nContext';
import { useScreenBottomInset, useScreenTopInset } from '../../navigation/tabBarLayout';
import { cardWords } from '../../roj/RojCard';
import type { MadeCard } from '../../roj/sending';
import { CardPreview, ShareWays, useCardsOpen } from '../../share/ShareCard';
import { ConfettiBurst, useCelebration } from '../../theme/CelebrationParts';
import { BURST } from '../../theme/celebration';
import { ClayButton } from '../../theme/glass';
import { usePageWidth } from '../../theme/pageWidth';
import { useTheme } from '../../theme/ThemeProvider';
import { layout, spacing } from '../../theme/tokens';

/**
 * A chapter finished, or the whole road: its painted card fills the screen, Hevalo glad beside the place the chapter was
 * about, with the ways to show friends under it and Continue as big as any of them. Shown once, after the results of the
 * lesson that finished it. Whoever may not post sees the card and goes on.
 */

/** The room the ways and the button keep under the card. */
const WAYS_ROOM = 128;
const BUTTON_ROOM = 56;

/** The card of what `chapter` finished. */
export function chapterCard({ id, number, title, road }: ChapterDone): MadeCard {
  if (road) return { card: { of: 'road', unit: 0, title: ROJ_ROAD_TITLE, garden: null } };
  return { id, card: { of: 'chapter', unit: number - 1, title, garden: null } };
}

export function ChapterMoment({ chapter, text, onContinue }: { chapter: ChapterDone; /** What other apps are given. */ text: string; onContinue: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const open = useCardsOpen();
  const top = useScreenTopInset();
  const bottom = useScreenBottomInset(spacing.md);
  const page = usePageWidth();
  const { height } = useWindowDimensions();
  const moment = useCelebration({ sound: 'complete' });
  useCelebrationHold(moment.playing);
  const post = useRef<View>(null);
  const card = chapterCard(chapter);
  const { title, line } = cardWords(t, card.card);

  const room = height - top - bottom - BUTTON_ROOM - spacing.lg - (open ? WAYS_ROOM + spacing.lg : 0);
  const width = Math.round(Math.min(page - layout.gutter * 2, (room * ROJ_W) / ROJ_H));

  const say = useEffectEvent(() => AccessibilityInfo.announceForAccessibility?.([title, line].filter(Boolean).join(', ')));
  useEffect(() => say(), []);

  const { travel } = moment.plan;
  const arrive = travel
    ? [
        { translateY: moment.art.interpolate({ inputRange: [0, 1], outputRange: [48, 0] }) },
        { scale: moment.art.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) },
      ]
    : [];
  return (
    <View style={[styles.screen, { paddingTop: top, paddingBottom: bottom }]} testID="lesson-chapter">
      <View style={styles.middle}>
        <Animated.View style={{ opacity: moment.art.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }), transform: arrive }}>
          <CardPreview card={card.card} width={width} post={post} />
        </Animated.View>
        {travel ? (
          <ConfettiBurst progress={moment.burst} count={BURST.lesson} seed={chapter.number * 31 + 7} colours={[colors.gold, colors.success, '#E5484D', '#FFFFFF']} reach={width * 0.8} />
        ) : null}
      </View>
      <Animated.View style={[styles.foot, { opacity: moment.details }]}>
        {open ? <ShareWays card={card} text={text} post={post} /> : null}
        <ClayButton label={t('common.continue')} tone="primary" size="large" onPress={onContinue} testID="lesson-chapter-continue" />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: layout.gutter, gap: spacing.lg },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  foot: { gap: spacing.lg },
});
