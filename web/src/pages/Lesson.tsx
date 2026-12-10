import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useApiGet } from '../lib/useApi';
import { ErrorState } from '../components/states';
import { useT } from '../i18n/I18nProvider';
import { LessonPlaceholder } from '../learn/LessonPlaceholder';
import { LessonLanguageGate } from '../learn/LessonLanguage';
import { LESSON_PATHS, SessionPlayer } from '../learn/SessionPlayer';
import type { LessonSessionView } from '../learn/types';
import { rememberCourseDialect } from '../stories/prefs';

/**
 * A lesson (/app/learn/lesson/:lessonId): the learner's session for it, resumed where it stopped since every answer is
 * saved, and played with hearts. `?course=` is where back goes and whose next lesson the results offer; the map's name
 * for it comes in the navigation state.
 */
export function Lesson(): React.JSX.Element {
  const { lessonId = '' } = useParams();
  const [params] = useSearchParams();
  const course = params.get('course');
  // One lesson per page: moving to another lesson's address starts it afresh rather than showing the first meanwhile.
  // A learner with the app in Kurmancî is asked first which language should explain it, once.
  return (
    <LessonLanguageGate exitTo={course ? `/app/learn/course/${encodeURIComponent(course)}` : '/app/learn'}>
      <LessonPage key={lessonId} lessonId={lessonId} />
    </LessonLanguageGate>
  );
}

function LessonPage({ lessonId }: { lessonId: string }): React.JSX.Element {
  const t = useT();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { state } = useLocation();
  const course = params.get('course');
  const title = (state as { title?: unknown } | null)?.title;
  // Opened from Learn's own path: back there, on the same course, not to the course's page.
  const from = (state as { from?: unknown } | null)?.from;
  const learnHome = typeof from === 'string' && /^\/app\/learn(\?|$)/.test(from) ? from : null;
  // A lesson in progress is never drawn from memory; the server says where it stands each time. Asking for hearts gives
  // a new session its three; one already open keeps what it started with.
  const { data, error, loading, reload } = useApiGet<LessonSessionView>(`/lessons/${encodeURIComponent(lessonId)}/session?hearts=1`, { fresh: true });
  // The lesson started again from the out-of-hearts panel: a new session, in place of the one the page opened with.
  const [again, setAgain] = useState<LessonSessionView | null>(null);
  const view = again ?? data;
  // The current course is the variety Stories opens on (stories/prefs.ts).
  useEffect(() => rememberCourseDialect(view?.dialect), [view?.dialect]);

  const exitTo = learnHome ?? (course ? `/app/learn/course/${encodeURIComponent(course)}` : '/app/learn');

  // The lesson's frame while its session loads, with the lesson's way out.
  if (loading && !view) return <LessonPlaceholder label={t('lesson.loading')} exitTo={exitTo} />;
  if (!view || (error && !again)) {
    return (
      <div className="container">
        <ErrorState
          title={t('lesson.loadFailed')}
          message={error ?? t('net.loadFailedBody')}
          onRetry={reload}
          back={{ to: exitTo, label: course && !learnHome ? t('lesson.backToCourse') : t('lesson.backToLearn') }}
        />
      </div>
    );
  }
  return (
    <SessionPlayer
      // A session the server closed, or one started again, is replaced by the new one, started afresh.
      key={view.sessionId}
      session={view}
      potions={view.potions}
      startedAgain={view === again}
      onStartedAgain={setAgain}
      kind="lesson"
      paths={LESSON_PATHS}
      title={typeof title === 'string' ? title : undefined}
      dialect={view.dialect}
      grammarMd={view.grammarMd}
      grammarLang={view.lessonLang}
      // The results offer the course's next lesson, read from its map once this one is done.
      courseId={course}
      lessonId={lessonId}
      exitTo={exitTo}
      exitLabel={course && !learnHome ? t('lesson.backToCourse') : t('lesson.backToLearn')}
      onPractise={(exerciseIds) => navigate('/app/learn/review', { state: { exerciseIds } })}
      onRestart={() => {
        setAgain(null);
        reload();
      }}
    />
  );
}
