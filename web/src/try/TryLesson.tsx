import { useEffect, useState } from 'react';
import { ErrorState } from '../components/states';
import { useT } from '../i18n/I18nProvider';
import { useApiGet } from '../lib/useApi';
import { LessonLanguageGate } from '../learn/LessonLanguage';
import { LessonPlaceholder } from '../learn/LessonPlaceholder';
import { courseProgress } from '../learn/map';
import { LESSON_PATHS, SessionPlayer } from '../learn/SessionPlayer';
import type { LessonSessionView } from '../learn/types';
import { useCourses } from '../learn/useCourses';
import { RoadDraftApplier } from '../road/RoadDraftApplier';
import { rememberCourseDialect } from '../stories/prefs';
import { GuestScope } from './GuestScope';
import { SaveOffer } from './SaveOffer';
import './try.css';

/** Where the lesson's ✕ and Escape go: back to the front page it was opened from. */
const EXIT = '/';

/**
 * A first lesson before any account (/try): a guest session (try/GuestScope.tsx) plays the first lesson up next, as a
 * new account's first lesson is found (pages/NextLesson.tsx), with the road built on /start sealed onto the guest. Its
 * celebration is the lessons' own; then the offer to keep it with an account (try/SaveOffer.tsx), or another lesson.
 */
export function TryLesson(): React.JSX.Element {
  const t = useT();
  // Each "next lesson" looks again, since the one just played now counts.
  const [round, setRound] = useState(0);
  return (
    <GuestScope start waiting={<LessonPlaceholder label={t('lesson.loading')} exitTo={EXIT} />}>
      <RoadDraftApplier />
      <UpNext key={round} onAnother={() => setRound((n) => n + 1)} />
    </GuestScope>
  );
}

function UpNext({ onAnother }: { onAnother: () => void }): React.JSX.Element {
  const t = useT();
  const { entries, error, reload } = useCourses();
  if (error) {
    return (
      <div className="container try-problem">
        <ErrorState title={t('lesson.loadFailed')} message={error} onRetry={reload} back={{ to: EXIT, label: t('nav.home') }} />
      </div>
    );
  }
  if (!entries) return <LessonPlaceholder label={t('lesson.loading')} exitTo={EXIT} />;
  for (const { course, map } of entries) {
    const next = map ? courseProgress(map).next : null;
    if (next) {
      return (
        <LessonLanguageGate exitTo={EXIT}>
          <TryLessonSession key={next.lessonId} lessonId={next.lessonId} courseId={course.id} title={next.title} onAnother={onAnother} />
        </LessonLanguageGate>
      );
    }
  }
  // Every lesson played: there is nothing left to try, only the account to keep it all.
  return <SaveOffer onAnother={null} />;
}

function TryLessonSession({
  lessonId,
  courseId,
  title,
  onAnother,
}: {
  lessonId: string;
  courseId: string;
  title: string;
  onAnother: () => void;
}): React.JSX.Element {
  const t = useT();
  const [finished, setFinished] = useState(false);
  // A lesson in progress is never drawn from memory; the server says where it stands each time.
  const { data, error, loading, reload } = useApiGet<LessonSessionView>(`/lessons/${encodeURIComponent(lessonId)}/session`, { fresh: true });
  useEffect(() => rememberCourseDialect(data?.dialect), [data?.dialect]);

  if (finished) return <SaveOffer onAnother={onAnother} />;
  if (loading && !data) return <LessonPlaceholder label={t('lesson.loading')} exitTo={EXIT} />;
  if (error || !data) {
    return (
      <div className="container try-problem">
        <ErrorState
          title={t('lesson.loadFailed')}
          message={error ?? t('common.somethingWentWrong')}
          onRetry={reload}
          back={{ to: EXIT, label: t('nav.home') }}
        />
      </div>
    );
  }
  return (
    <SessionPlayer
      // A session the server closed is replaced by a new one, started afresh.
      key={data.sessionId}
      session={data}
      kind="lesson"
      paths={LESSON_PATHS}
      title={title}
      dialect={data.dialect}
      grammarMd={data.grammarMd}
      grammarLang={data.lessonLang}
      courseId={courseId}
      lessonId={lessonId}
      exitTo={EXIT}
      exitLabel={t('nav.home')}
      // Practising mistakes is the app's; here the results end on the offer instead (learn/Results.tsx `onFinished`).
      onPractise={() => undefined}
      onRestart={reload}
      onFinished={() => setFinished(true)}
    />
  );
}
