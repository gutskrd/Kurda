import { useId, useState } from 'react';
import { numberText } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { HevaloWindow } from '../characters/HevaloWindow';
import { LinkButton } from '../components/Button';
import { CloseIcon } from '../components/icons';
import { useLocale, useT } from '../i18n/I18nProvider';
import { showSnack } from '../lib/snack';
import './first-lesson.css';

/** Where Start goes (pages/NextLesson.tsx), told to come back Home rather than to the course (pages/Lesson.tsx). */
const NEXT_LESSON = '/app/learn/next';
export const FROM_HOME = '/app';
const HIDDEN_KEY = 'hevalo.firstLesson.hidden';
/** How tall Hevalo's window is drawn beside the words; its width then matches the card's other pictures. */
const WINDOW_H = 96;

function hiddenFor(userId: string | undefined): boolean {
  try {
    return userId !== undefined && localStorage.getItem(HIDDEN_KEY) === userId;
  } catch {
    return false;
  }
}

function keepHidden(userId: string, hidden: boolean): void {
  try {
    if (hidden) localStorage.setItem(HIDDEN_KEY, userId);
    else localStorage.removeItem(HIDDEN_KEY);
  } catch {
    // Nowhere to keep it: it stays as chosen until the page is opened again.
  }
}

/**
 * Home's one invitation for someone who has not learned yet: Hevalo leaning in at his window, what lesson 1 is, and one
 * button into it. A ✕ hides it for this account in this browser, with Undo, since the lesson always waits in Learn; it
 * goes by itself once a lesson is done (shared `homeRow`).
 */
export function FirstLessonCard(): React.JSX.Element | null {
  const t = useT();
  const locale = useLocale();
  const { user } = useAuth();
  const [hidden, setHidden] = useState(() => hiddenFor(user?.id));
  const titleId = useId();
  if (hidden || !user) return null;
  const hide = (): void => {
    keepHidden(user.id, true);
    setHidden(true);
    showSnack({
      text: t('home.first.hidden'),
      action: {
        label: t('common.undo'),
        onPress: () => {
          keepHidden(user.id, false);
          setHidden(false);
        },
      },
    });
  };
  return (
    <section className="first-lesson" aria-labelledby={titleId}>
      <HevaloWindow size={WINDOW_H} className="first-lesson-art" />
      <div className="first-lesson-text">
        <p className="first-lesson-kicker">{t('home.first.kicker', { n: numberText(1, locale) })}</p>
        <h2 className="first-lesson-title" id={titleId}>
          {t('home.first.title')}
        </h2>
        <p className="first-lesson-line">{t('home.first.line')}</p>
      </div>
      <button type="button" className="icon-btn first-lesson-hide" aria-label={t('home.first.hide')} title={t('home.first.hide')} onClick={hide}>
        <CloseIcon size={18} />
      </button>
      <LinkButton block to={NEXT_LESSON} state={{ from: FROM_HOME }} className="first-lesson-go">
        {t('home.first.go')}
      </LinkButton>
    </section>
  );
}
