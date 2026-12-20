import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useI18n, useT } from '../i18n/I18nProvider';
import type { ComposedPost } from './types';
import { dateTag } from '@kurda/shared';

/** The server drafts an older phone app saved for `userId`, asked for while a new post is written; none for null. */
export function useOldDrafts(userId: string | null): ComposedPost[] {
  const { client } = useAuth();
  const [drafts, setDrafts] = useState<ComposedPost[]>([]);
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void client.get<{ posts: ComposedPost[] }>('/me/library/drafts?limit=20').then((res) => {
      if (!cancelled && res.ok) setDrafts(res.data.posts ?? []);
    });
    return () => {
      cancelled = true;
    };
  }, [client, userId]);
  return drafts;
}

/**
 * Server drafts saved by an older phone app (`GET /me/library/drafts`), offered in the composer so a half-finished
 * story is not lost; choosing one opens it to finish and post.
 */
export function OldDrafts({
  drafts,
  onChoose,
  onBack,
}: {
  drafts: ComposedPost[];
  onChoose: (post: ComposedPost) => void;
  onBack: () => void;
}): React.JSX.Element {
  const t = useT();
  const { locale } = useI18n();
  const when = (iso: string): string => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(dateTag(locale), { day: 'numeric', month: 'short', year: 'numeric' });
  };
  return (
    <div className="cmp-drafts">
      <p className="cmp-hint">{t('composer.oldDrafts.lead')}</p>
      <ul className="cmp-draft-list">
        {drafts.map((d) => {
          const name = d.title?.trim() || d.body.trim().split('\n')[0]?.slice(0, 80) || t('composer.oldDrafts.untitled');
          return (
            <li key={d.id}>
              <button type="button" className="cmp-draft" onClick={() => onChoose(d)}>
                <span className="cmp-draft-name">{name}</span>
                <span className="cmp-draft-meta">
                  {t('composer.oldDrafts.saved', { date: when(d.updatedAt ?? d.createdAt) })}
                  {d.media.length > 0 && ` · ${t('composer.oldDrafts.pictures', { count: d.media.length })}`}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" className="cmp-chip" onClick={onBack}>
        {t('composer.oldDrafts.back')}
      </button>
    </div>
  );
}
