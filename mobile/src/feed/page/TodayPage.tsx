import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { EventBanner } from '../../events/EventBanner';
import { TodayRow, type HomeDay } from '../../home/TodayRow';
import { useI18n } from '../../i18n/I18nContext';
import { HeldBanner } from '../../reports/HeldNotice';
import { RojRow } from '../../roj/RojRow';
import { ScrollView } from '../../theme/Scroll';
import { GradientBackground } from '../../theme/glass';
import { Icon } from '../../theme/Icon';
import { heldDim } from '../../theme/MotionParts';
import { tallNow } from '../../theme/origin';
import { Pressable } from '../../theme/Pressable';
import { useTheme } from '../../theme/ThemeProvider';
import { layout, radii, spacing } from '../../theme/tokens';
import { PageSkeleton } from './PageSkeleton';
import type { PageRoom } from './PostPage';

/**
 * Home's first page, today: friends' days, the one thing to do next, and under them the first post, which fills what is
 * left of the screen. Where that is too little for a post, an arrow leads to it, one swipe further. The page scrolls
 * inside itself only where it is taller than the screen, and stays below Home's see-through header, with a line between
 * them while something is above it.
 */

/** From this much height between the header and the tab bar on, the first lesson shows its picture; under it, no line of explanation. */
const TALL = 600;

export function TodayPage({
  day,
  width,
  height,
  room,
  refreshKey,
  known,
  onPosts,
  onTop,
  left,
  children,
}: {
  day: HomeDay | null;
  width: number;
  height: number;
  room: PageRoom;
  refreshKey: number;
  /** What the page's own part holds is known, so it takes the room it will have. */
  known: boolean;
  /** Goes to the posts; null until it is known whether one stands here. */
  onPosts: (() => void) | null;
  /** Told how high the page's own part is, whenever that changes. */
  onTop: (height: number) => void;
  /** The height left under it, down to the screen's edge. */
  left: number;
  /** What stands there; null leaves the arrow. */
  children: ReactNode;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const [long, setLong] = useState(0);
  const [under, setUnder] = useState(false);
  const own = height - room.top;
  const part = useRef<View>(null);
  // Told with the layout itself: a frame later, the post under it would first have been laid too tall.
  useLayoutEffect(() => {
    const tall = known ? tallNow(part.current) : null;
    if (tall !== null) onTop(tall);
  }, [known, onTop]);
  return (
    <View style={{ width, height }} testID="today-page">
      <GradientBackground>
        <ScrollView
          testID="today-page-scroll"
          style={{ marginTop: room.top }}
          nestedScrollEnabled
          scrollEnabled={!children && long > own + 1}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={(_, h) => setLong(h)}
          onScroll={(e) => setUnder(e.nativeEvent.contentOffset.y > 1)}
          scrollEventThrottle={16}
          contentContainerStyle={children ? { height: own } : { minHeight: own, paddingBottom: room.bottom }}
        >
          <View ref={part} onLayout={(e) => onTop(e.nativeEvent.layout.height)} testID="today-page-top">
            <RojRow refreshKey={refreshKey} />
            <View style={styles.rest}>
              {/* Where a held account lands: what waits and that learning does not. */}
              <HeldBanner />
              <EventBanner />
              {day ? <TodayRow day={day} tall={own - room.bottom >= TALL} /> : null}
            </View>
          </View>
          {children ? (
            <View style={[styles.first, { height: left }]} testID="today-page-first">
              {children}
            </View>
          ) : onPosts ? (
            <View style={styles.on}>
              <Pressable
                onPress={onPosts}
                accessibilityRole="button"
                accessibilityLabel={t('feed.sortFilter.apply')}
                testID="today-page-posts"
                style={({ pressed }) => [styles.arrow, { backgroundColor: colors.controlTrack }, pressed && heldDim]}
              >
                <Icon name="chevron-down" size={24} color={colors.textPrimary} />
              </Pressable>
            </View>
          ) : (
            // Until the day is known, and with it the room a post has here, the page shows that one is coming.
            <View style={styles.coming}>
              <PageSkeleton />
            </View>
          )}
        </ScrollView>
        {under ? <View pointerEvents="none" testID="today-page-line" style={[styles.line, { top: room.top, backgroundColor: colors.separator }]} /> : null}
      </GradientBackground>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth },
  rest: { paddingHorizontal: layout.gutter, paddingTop: spacing.sm, gap: spacing.sm },
  first: { overflow: 'hidden', borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl },
  coming: { flex: 1, justifyContent: 'center', paddingHorizontal: layout.gutter },
  on: { marginTop: 'auto', alignItems: 'center', paddingVertical: spacing.sm },
  arrow: { width: 48, height: 48, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
});
