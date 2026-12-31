/** The course page's head above its path: the way back, the course's name and progress, its sibling courses, and the next lesson. */
import { Link } from 'react-router-dom';
import { LinkButton } from '../components/Button';
import { ArrowIcon } from '../components/icons';
import { useT } from '../i18n/I18nProvider';
import { courseProgress } from './map';
import { lessonHref } from './pathStops';
import type { CourseMap, CourseSummary } from './types';

export function CourseHeader({
  data,
  courses,
  courseId,
  home,
}: {
  data: CourseMap;
  courses: CourseSummary[];
  courseId: string;
  /** Where a lesson opened from here returns to. */
  home: string | null;
}): React.JSX.Element {
  const t = useT();
  const progress = courseProgress(data);
  return (
    <div className="page-header lp-head">
      {/* The way back, as on every page: a chevron pointing back in the page's direction, then the words. */}
      <Link to="/app/learn" className="back-link">
        <ArrowIcon size={16} />
        {t('coursemap.back')}
      </Link>
      <h1 className="page-title">{data.course.title}</h1>
      <p className="page-sub">{t('coursemap.progress', { done: progress.done, total: progress.total })}</p>
      {courses.length > 1 && (
        <nav className="lp-courses" aria-label={t('coursemap.courses')}>
          {courses.map((c) => (
            <Link
              key={c.id}
              to={`/app/learn/course/${encodeURIComponent(c.id)}`}
              className={`lp-course${c.id === courseId ? ' is-on' : ''}`}
              aria-current={c.id === courseId ? 'page' : undefined}
            >
              {c.title}
            </Link>
          ))}
        </nav>
      )}
      {progress.next && (
        <LinkButton to={lessonHref(progress.next.lessonId, data.course.id)} state={{ title: progress.next.title, from: home }} className="lp-continue">
          {progress.done === 0 ? t('learn.start') : t('learn.continue')}
        </LinkButton>
      )}
    </div>
  );
}
