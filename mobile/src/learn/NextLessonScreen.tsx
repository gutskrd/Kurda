import { useEffect, useEffectEvent, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useAuth } from '../auth/AuthContext';
import { describeError, isRetryable } from '../api/errors';
import type { ApiError } from '../api/types';
import type { CourseMap, CourseSummary } from '../coursemap/types';
import { useI18n } from '../i18n/I18nContext';
import { SessionLoading } from '../lesson/LessonPlayerScreen';
import type { RootNavigation } from '../navigation/rootStack';
import { EmptyState } from '../theme/EmptyState';
import { GradientBackground } from '../theme/glass';
import { AskWhenBack } from '../net/backOnline';
import { nextStep, type NextStep } from './next';

/**
 * "Your next lesson", the website's /app/learn/next: finds the lesson Learn's card would start (learn/next.ts) and
 * opens it in this screen's place. Nothing left to start leaves for Learn, or for a child, whose home has no review,
 * for practice. A course list or map that cannot be read says so, with Retry and Back.
 */
export function NextLessonScreen({
  onLesson,
  onLearn,
}: {
  onLesson: (lessonId: string, courseId: string) => void;
  onLearn: () => void;
}): React.JSX.Element {
  const { client, isChild } = useAuth();
  const { t } = useI18n();
  const navigation = useNavigation<RootNavigation>();
  const [failed, setFailed] = useState<ApiError | null>(null);
  const [attempt, setAttempt] = useState(0);

  // Where the answer leads, by the ways on as they are when it comes.
  const goOn = useEffectEvent((step: NextStep | null) => {
    if (step && step.kind !== 'review') onLesson(step.lessonId, step.courseId);
    else if (step && isChild) navigation.replace('PracticeHub');
    else onLearn();
  });

  useEffect(() => {
    let live = true;
    setFailed(null);
    void (async () => {
      const list = await client.get<{ courses: CourseSummary[] }>('/courses');
      if (!live) return;
      if (!list.ok) {
        setFailed(list.error);
        return;
      }
      const maps = await Promise.all(list.data.courses.map((c) => client.get<CourseMap>(`/courses/${c.id}/map`)));
      if (!live) return;
      const step = nextStep(
        list.data.courses.map((c, i) => {
          const map = maps[i]!;
          return { course: c, map: map.ok ? map.data : null };
        }),
      );
      // No step with a map unread: the next lesson is unknown, not missing.
      const unread = maps.find((m) => !m.ok);
      if (!step && unread && !unread.ok) setFailed(unread.error);
      else goOn(step);
    })();
    return () => {
      live = false;
    };
    // As the screen opens, and again on Retry.
  }, [client, attempt]);

  if (failed) {
    const back = { label: t('common.back'), onPress: onLearn };
    const retry = isRetryable(failed) ? { label: t('common.retry'), onPress: () => setAttempt((n) => n + 1) } : null;
    return (
      <GradientBackground>
        <View style={styles.centre}>
          {retry ? <AskWhenBack ask={retry.onPress} /> : null}
          <EmptyState scene="stork" title={t('lesson.next.notFound')} body={describeError(failed, t)} action={retry ?? back} secondary={retry ? back : undefined} />
        </View>
      </GradientBackground>
    );
  }
  // The lesson's frame with its ✕ from the first moment, since this screen only ever leads to a lesson.
  return <SessionLoading onExit={onLearn} />;
}

const styles = StyleSheet.create({
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
