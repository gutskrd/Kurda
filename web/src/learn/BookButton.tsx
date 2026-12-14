import { resolveLessonLang, roadBookFileName } from '@kurda/shared';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { Button, useDoneFlash } from '../components/Button';
import { BookIcon } from '../components/icons';
import { useI18n, useT } from '../i18n/I18nProvider';
import { API_URL } from '../lib/config';
import { showNotice } from '../lib/notice';
import { saveFile } from '../lib/saveFile';
import { useApiGet } from '../lib/useApi';
import './book.css';

/** How long the book may take before the reader is told it is being made; a book already made comes sooner. */
const SLOW_MS = 1200;

/**
 * Hevalo's book on Learn › Stories: one small button that saves the PDF of every online chapter (api/src/books) in the
 * language the learner's lessons explain themselves in. The server may take a few seconds to make an edition, so the
 * button works where it was pressed and says so. It is there only once a chapter is online.
 */
export function BookButton(): React.JSX.Element | null {
  const t = useT();
  const { locale } = useI18n();
  const { user } = useAuth();
  const { data } = useApiGet<{ chapters: number[] }>('/books/road');
  const [busy, setBusy] = useState(false);
  const [done, flash] = useDoneFlash();
  const live = useRef(true);
  useEffect(
    () => () => {
      live.current = false;
    },
    [],
  );

  // An answer without a chapter list (an older server, a stand-in) shows no button.
  const chapters = Array.isArray(data?.chapters) ? data.chapters : [];
  if (chapters.length === 0) return null;
  const lang = resolveLessonLang(user?.lessonLang, locale) ?? 'en';
  const about = chapters.length === 1 ? t('book.aboutOne') : t('book.about', { count: new Intl.NumberFormat(locale).format(chapters.length) });

  const save = async (): Promise<void> => {
    setBusy(true);
    const slow = window.setTimeout(() => showNotice(t('book.preparing')), SLOW_MS);
    try {
      const res = await fetch(`${API_URL}/books/road.pdf?lang=${lang}`);
      if (!res.ok) throw new Error(`book ${res.status}`);
      saveFile(await res.blob(), roadBookFileName(lang, chapters));
      if (live.current) flash();
      showNotice(t('book.saved'));
    } catch {
      showNotice(t('book.failed'));
    } finally {
      window.clearTimeout(slow);
      if (live.current) setBusy(false);
    }
  };

  return (
    <Button variant="secondary" size="sm" className="book-btn" busy={busy} done={done} title={about} onClick={() => void save()}>
      <BookIcon size={18} />
      {t('book.title')}
    </Button>
  );
}
