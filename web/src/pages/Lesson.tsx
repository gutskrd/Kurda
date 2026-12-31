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
  const { state } = useLocation();
  // One lesson per page: moving to another lesson's address starts it afresh rather than showing the first meanwhile.
  // A learner with the app in Kurmancî is asked first which language should explain it, once.
  return (
    <LessonLanguageGate exitTo={lessonExit(state, params.get('course')).to}>
      <LessonPage key={lessonId} lessonId={lessonId} />
    </LessonLanguageGate>
  );
}

/**
 * Where a lesson's ✕, Escape and Done lead: back to Learn's own path when opened there, Home when opened from Home's
 * card, and otherwise to the course's page.
 */
function lessonExit(state: unknown, course: string | null): { to: string; back: 'learn' | 'home' | 'course' } {
  const from = (state as { from?: unknown } | null)?.from;
  if (from === '/app') return { to: from, back: 'home' };
  if (typeof from === 'string' && /^\/app\/learn(\?|$)/.test(from)) return { to: from, back: 'learn' };
  return course ? { to: `/app/learn/course/${encodeURIComponent(course)}`, back: 'course' } : { to: '/app/learn', back: 'learn' };
}

function LessonPage({ lessonId }: { lessonId: string }): React.JSX.Element {
  const t = useT();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { state } = useLocation();
  const course = params.get('course');
  const title = (state as { title?: unknown } | null)?.title;
  const exit = lessonExit(state, course);
  // A lesson in progress is never drawn from memory; the server says where it stands each time. Asking for hearts gives
  // a new session its three; one already open keeps what it started with.
  const { data, error, loading, reload } = useApiGet<LessonSessionView>(`/lessons/${encodeURIComponent(lessonId)}/session?hearts=1`, { fresh: true });
  // The lesson started again from the out-of-hearts panel: a new session, in place of the one the page opened with.
  const [again, setAgain] = useState<LessonSessionView | null>(null);
  const view = again ?? data;
  // The current course is the variety Stories opens on (stories/prefs.ts).
  useEffect(() => rememberCourseDialect(view?.dialect), [view?.dialect]);

  const exitTo = exit.to;
  const exitLabel = exit.back === 'home' ? t('lesson.backToHome') : exit.back === 'course' ? t('lesson.backToCourse') : t('lesson.backToLearn');

  // The lesson's frame while its session loads, with the lesson's way out.
  if (loading && !view) return <LessonPlaceholder label={t('lesson.loading')} exitTo={exitTo} />;
  if (!view || (error && !again)) {
    return (
      <div className="container">
        <ErrorState
          title={t('lesson.loadFailed')}
          message={error ?? t('net.loadFailedBody')}
          onRetry={reload}
          back={{ to: exitTo, label: exitLabel }}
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
      exitLabel={exitLabel}
      onPractise={(exerciseIds) => navigate('/app/learn/review', { state: { exerciseIds } })}
      onRestart={() => {
        setAgain(null);
        reload();
      }}
    />
  );
}
