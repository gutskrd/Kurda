/**
 * Downloads: the units this phone keeps for offline use, with their lessons, which open from here with no connection
 * (the lesson road needs one to draw), the room they take, and the way to remove each. It says how many units a phone
 * keeps and how many lessons finished offline are still waiting to be sent. Past the end of Hevalo+ the phone knows, the
 * lessons wait until it has been online.
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { OFFLINE_MAX_UNITS } from '@kurda/shared';
import { formatNumber, formatSize } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { useDirection } from '../reports/direction';
import { BottomSheet } from '../theme/BottomSheet';
import { EmptyState } from '../theme/EmptyState';
import { ScrollView } from '../theme/Scroll';
import { ClayButton, GradientBackground } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { useOffline, type KeptUnit } from './OfflineContext';
import { WaitingNote } from './WaitingNote';

export function DownloadsScreen({
  onExit,
  onLesson,
  onLessons,
}: {
  onExit: () => void;
  onLesson: (lessonId: string, courseId: string) => void;
  /** Leads to the lessons, whose chapters can be kept, while none is. */
  onLessons: () => void;
}): React.JSX.Element {
  const offline = useOffline();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const [removing, setRemoving] = useState<KeptUnit | null>(null);
  const units = offline?.units ?? [];
  const shut = offline?.member === false;
  const bytes = units.reduce((sum, u) => sum + u.bytes, 0);

  return (
    <GradientBackground>
      <View style={styles.screen}>
        <ScreenHeader title={t('offline.downloads')} onBack={onExit} />
        <ScrollView contentContainerStyle={styles.list}>
          <WaitingNote />
          {units.length === 0 ? (
            <EmptyState scene="hedgehog" title={t('offline.none')} body={t('offline.noneBody')} action={{ label: t('practice.hub.toLessons'), onPress: onLessons }} />
          ) : (
            <>
              <Text style={[styles.help, dir.text, { color: colors.textSecondary }]}>
                {t('offline.room', { size: formatSize(bytes, locale), count: formatNumber(units.length, locale), max: formatNumber(OFFLINE_MAX_UNITS, locale) })}
              </Text>
              {shut ? (
                <Text style={[styles.help, dir.text, { color: colors.textPrimary }]} testID="downloads-shut">
                  {t('offline.shut')}
                </Text>
              ) : null}
              {units.map((unit) => (
                <View key={unit.unitId} style={[styles.unit, { backgroundColor: colors.controlTrack }]} testID="downloads-unit">
                  <View style={[styles.head, { flexDirection: dir.row }]}>
                    <View style={styles.main}>
                      {/* Course text keeps its own direction on a right-to-left page. */}
                      <Text style={[styles.name, dir.free, { color: colors.textPrimary }]}>{unit.title}</Text>
                      <Text style={[styles.meta, dir.text, { color: colors.textSecondary }]}>
                        {unit.whole
                          ? t('offline.unitSize', { count: formatNumber(unit.lessons.length, locale), size: formatSize(unit.bytes, locale) })
                          : t('offline.unfinished')}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => setRemoving(unit)}
                      accessibilityRole="button"
                      accessibilityLabel={t('offline.removeWhich', { unit: unit.title })}
                      reach="open"
                      reachSize={{ height: 24 }}
                      style={({ pressed }) => pressed && heldDim}
                    >
                      <Icon name="trash" size={24} color={colors.textSecondary} />
                    </Pressable>
                  </View>
                  {unit.whole
                    ? unit.lessons.map((lesson) => (
                        <Pressable
                          key={lesson.lessonId}
                          onPress={() => onLesson(lesson.lessonId, unit.courseId)}
                          disabled={shut}
                          accessibilityRole="button"
                          style={({ pressed }) => [styles.lesson, { flexDirection: dir.row, borderTopColor: colors.separator }, pressed && heldDim]}
                        >
                          <Icon name={shut ? 'lock' : 'book'} size={18} color={colors.textSecondary} grows />
                          <Text style={[styles.lessonName, dir.free, { color: shut ? colors.textSecondary : colors.textPrimary }]}>{lesson.title}</Text>
                        </Pressable>
                      ))
                    : null}
                </View>
              ))}
            </>
          )}
        </ScrollView>
      </View>
      <BottomSheet visible={removing !== null} onClose={() => setRemoving(null)} title={t('offline.removeWhich', { unit: removing?.title ?? '' })} testID="downloads-remove">
        <Text style={[styles.help, dir.text, { color: colors.textSecondary }]}>{t('offline.removeHint')}</Text>
        <View style={styles.actions}>
          <ClayButton
            label={t('common.remove')}
            tone="danger"
            onPress={() => {
              const unit = removing;
              setRemoving(null);
              if (unit) void offline?.remove(unit.unitId);
            }}
          />
          <ClayButton label={t('common.cancel')} variant="outline" onPress={() => setRemoving(null)} />
        </View>
      </BottomSheet>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { paddingHorizontal: layout.gutter, paddingVertical: spacing.lg, gap: spacing.sm },
  help: { fontSize: typography.sizes.text, lineHeight: 23 },
  unit: { borderRadius: radii.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  head: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  main: { flex: 1 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  meta: { fontSize: typography.sizes.text },
  lesson: { alignItems: 'center', gap: spacing.sm, minHeight: 44, borderTopWidth: StyleSheet.hairlineWidth },
  lessonName: { flex: 1, fontSize: typography.sizes.text },
  actions: { gap: spacing.sm, marginTop: spacing.sm },
});
