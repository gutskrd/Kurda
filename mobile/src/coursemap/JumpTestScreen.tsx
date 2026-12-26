import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { PATH_JUMP, type RecordedAnswer } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { describeError, isRetryable } from '../api/errors';
import type { ApiError } from '../api/types';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { SessionLoading, SessionPlayer } from '../lesson/LessonPlayerScreen';
import type { Exercise, SessionView } from '../lesson/types';
import { PRACTICE_PATHS } from '../practice/PracticeScreen';
import { GradientBackground } from '../theme/glass';
import { JumpResults } from './JumpResults';
import { EmptyState } from '../theme/EmptyState';

/** The start-test response (api/src/jump/service.ts `JumpTest`). */
export interface JumpTestStart {
  sessionId: string;
  exercises: Exercise[];
  answered: Record<string, RecordedAnswer>;
  jump: { unitId: string; unitNumber: number; unitTitle: string; mistakesAllowed: number; triesLeft: number };
}

/**
 * A test that jumps ahead to a unit. It starts here (or resumes today's unfinished one), plays in the lesson
 * player with the same grading, and ends on JumpResults. A test that cannot start says why.
 */
export function JumpTestScreen({
  courseId,
  unitId,
  onExit,
  onPath,
  onAgain,
}: {
  courseId: string;
  unitId: string;
  onExit: () => void;
  /** Back to the lesson path, which shows what the test opened. */
  onPath: () => void;
  /** Starts another test at the same unit in place of this one. */
  onAgain: () => void;
}): React.JSX.Element {
  const { client } = useAuth();
  const { t, locale } = useI18n();
  const [start, setStart] = useState<JumpTestStart | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setError(null);
    void client.post<JumpTestStart>(`/courses/${courseId}/jump`, { unitId }).then((res) => {
      if (!active) return;
      if (res.ok) setStart(res.data);
      else setError(res.error);
    });
    return () => {
      active = false;
    };
  }, [client, courseId, unitId, attempt]);

  if (error) {
    const code = error.code;
    const title =
      code === 'JUMP_LIMIT' ? t('coursemap.jump.limitTitle') : code === 'JUMP_EMPTY' ? t('coursemap.jump.emptyTitle') : t('coursemap.jump.startFailed');
    const detail =
      code === 'JUMP_LIMIT'
        ? t('coursemap.jump.limit', { count: formatNumber(PATH_JUMP.triesPerDay, locale) })
        : code === 'JUMP_EMPTY'
          ? t('coursemap.jump.empty')
          : describeError(error, t);
    const onward = { label: t('coursemap.jump.keepLearning'), onPress: onPath };
    const again = code !== 'JUMP_LIMIT' && code !== 'JUMP_EMPTY' && isRetryable(error);
    return (
      <GradientBackground>
        <View style={styles.centered}>
          <EmptyState
            scene={code === 'JUMP_LIMIT' ? 'tortoise' : code === 'JUMP_EMPTY' ? 'hen' : 'stork'}
            title={title}
            body={detail}
            action={again ? { label: t('common.retry'), onPress: () => setAttempt((n) => n + 1) } : onward}
            secondary={again ? onward : undefined}
          />
        </View>
      </GradientBackground>
    );
  }

  // The lesson's frame with its ✕, the only way out of a full-screen modal while the test starts.
  if (!start) return <SessionLoading onExit={onExit} />;

  const view: SessionView = {
    sessionId: start.sessionId,
    lessonId: '',
    expiresAt: '2999-01-01T00:00:00Z',
    completed: false,
    exercises: start.exercises.map((ex, i) => ({ ...ex, position: i + 1 })),
    answered: start.answered,
  };
  return (
    <SessionPlayer
      view={view}
      paths={PRACTICE_PATHS}
      kind="practice"
      onExit={onExit}
      onRestart={onAgain}
      renderResults={(results) => <JumpResults test={start.jump} outcome={results.jump ?? null} onPath={onPath} onAgain={onAgain} />}
    />
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: 'center' },
});
