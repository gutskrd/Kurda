import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { DayWordCard } from '../../dayword/DayWordCard';
import { EventBanner } from '../../events/EventBanner';
import { TodayRow, type HomeDay } from '../../home/TodayRow';
import { useI18n } from '../../i18n/I18nContext';
import { HeldBanner } from '../../reports/HeldNotice';
import { RojRow } from '../../roj/RojRow';
import { GradientBackground } from '../../theme/glass';
import { Icon } from '../../theme/Icon';
import { heldDim } from '../../theme/MotionParts';
import { Pressable } from '../../theme/Pressable';
import { useTheme } from '../../theme/ThemeProvider';
import { layout, radii, spacing } from '../../theme/tokens';
import type { PageRoom } from './PostPage';

/**
 * Home's first page, today: friends' days as faces, the day's word, and the one thing to do next. The
 * posts begin one swipe further, or a tap on the arrow at its foot. It scrolls inside itself only where it is taller
 * than the screen, and stays below Home's see-through header, with a line between them while something is above it.
 */
export function TodayPage({ day, width, height, room, refreshKey, onPosts }: { day: HomeDay | null; width: number; height: number; room: PageRoom; refreshKey: number; onPosts: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const [tall, setTall] = useState(0);
  const [under, setUnder] = useState(false);
  const own = height - room.top;
  return (
    <View style={{ width, height }} testID="today-page">
      <GradientBackground>
        <ScrollView
          testID="today-page-scroll"
          style={{ marginTop: room.top }}
          nestedScrollEnabled
          scrollEnabled={tall > own + 1}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={(_, h) => setTall(h)}
          onScroll={(e) => setUnder(e.nativeEvent.contentOffset.y > 1)}
          scrollEventThrottle={16}
          contentContainerStyle={{ minHeight: own, paddingBottom: room.bottom }}
        >
          <RojRow refreshKey={refreshKey} />
          <View style={styles.rest}>
            {/* Where a held account lands: what waits and that learning does not. */}
            <HeldBanner />
            <EventBanner />
            <DayWordCard />
            {day ? <TodayRow day={day} /> : null}
          </View>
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
        </ScrollView>
        {under ? <View pointerEvents="none" testID="today-page-line" style={[styles.line, { top: room.top, backgroundColor: colors.separator }]} /> : null}
      </GradientBackground>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth },
  rest: { paddingHorizontal: layout.gutter, paddingTop: spacing.sm, gap: spacing.sm },
  on: { marginTop: 'auto', alignItems: 'center', paddingVertical: spacing.sm },
  arrow: { width: 48, height: 48, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
});
