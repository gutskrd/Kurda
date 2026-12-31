/**
 * A downloaded lesson played with no connection: read from this phone, graded here (play.ts), and ended on results of
 * its own, which give the score and say the lesson counts once the phone is back online, when the server has graded it
 * again and awarded what an online lesson would.
 */
import { useEffect, useState, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import type { OfflineLesson as Lesson, OfflineUnit } from '@kurda/shared';
import { Text } from '../theme/Text';
import { ClayButton, GradientBackground } from '../theme/glass';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
import { useNewest } from '../theme/useNewest';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../i18n/format';
import { useDirection } from '../reports/direction';
import { SessionLoading, SessionPlayer } from '../lesson/LessonPlayerScreen';
import type { SessionPaths, SessionTransport } from '../lesson/transport';
import type { SessionResults, SessionView } from '../lesson/types';
import { useOffline, type KeptUnit } from './OfflineContext';
import { offlineTransport, offlineView, startPlay } from './play';

/** Never asked: a downloaded lesson is graded by `offlineTransport`. */
const NO_PATHS: SessionPaths = { answers: () => '', retry: () => '', complete: () => '' };

export function OfflineLesson({
  unit,
  lessonId,
  onExit,
  onNext,
}: {
  unit: KeptUnit;
  lessonId: string;
  onExit: () => void;
  onNext?: (lessonId: string) => void;
}): React.JSX.Element {
  const offline = useOffline();
  const { colors } = useTheme();
  const { t } = useI18n();
  // Read once per lesson: the provider's value changes as downloads and sendings move, which must not restart it.
  const reader = useRef(offline);
  useNewest(reader, offline);
  const kept = useRef(unit);
  useNewest(kept, unit);
  const [ready, setReady] = useState<{ lesson: Lesson; view: SessionView; transport: SessionTransport } | 'damaged' | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      const pack: OfflineUnit | null = reader.current ? await reader.current.load(kept.current) : null;
      const lesson = pack?.lessons.find((l) => l.lessonId === lessonId);
      if (!pack || !lesson) {
        if (active) setReady('damaged');
        return;
      }
      const played = await startPlay(pack.downloadId, lessonId);
      const transport = offlineTransport(pack, lesson, played, (attempt) => reader.current?.finish(attempt) ?? Promise.resolve());
      if (active) setReady({ lesson, view: offlineView(pack, lesson, played), transport });
    })();
    return () => {
      active = false;
    };
  }, [unit.downloadId, lessonId]);

  if (ready === null) return <SessionLoading onExit={onExit} />;
  if (ready === 'damaged') {
    return (
      <GradientBackground>
        <View style={styles.centered}>
          <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">
            {t('offline.damaged')}
          </Text>
          <ClayButton label={t('common.back')} onPress={onExit} />
        </View>
      </GradientBackground>
    );
  }
  const at = unit.lessons.findIndex((l) => l.lessonId === lessonId);
  const next = at >= 0 ? (unit.lessons[at + 1] ?? null) : null;
  return (
    <SessionPlayer
      view={ready.view}
      paths={NO_PATHS}
      transport={ready.transport}
      onExit={onExit}
      title={ready.lesson.title}
      renderResults={(results) => <OfflineResults results={results} onDone={onExit} onNext={next && onNext ? () => onNext(next.lessonId) : undefined} />}
    />
  );
}

/** The end of a lesson played offline: the score as this phone counted it, and that the rest comes once it is sent. */
function OfflineResults({ results, onDone, onNext }: { results: SessionResults; onDone: () => void; onNext?: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  return (
    <View style={styles.centered} testID="offline-results">
      <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">
        {t('offline.results.title')}
      </Text>
      <Text style={[styles.body, dir.text, { color: colors.textPrimary }]}>
        {t('offline.results.score', { correct: formatNumber(results.correct, locale), total: formatNumber(results.total, locale) })}
      </Text>
      <Text style={[styles.body, dir.text, { color: colors.textSecondary }]}>{t('offline.results.kept')}</Text>
      <View style={styles.actions}>
        {onNext ? <ClayButton label={t('lesson.results.next')} tone="primary" size="large" onPress={onNext} /> : null}
        <ClayButton label={t('common.done')} variant={onNext ? 'outline' : 'solid'} tone={onNext ? 'neutral' : 'primary'} size="large" onPress={onDone} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl },
  title: { fontSize: typography.sizes.title, fontWeight: typography.weights.semibold, textAlign: 'center' },
  body: { fontSize: typography.sizes.text, lineHeight: 23, textAlign: 'center' },
  actions: { alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.sm },
});
