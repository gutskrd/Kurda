/** The composer's head: Cancel or Back, what is being written, and the way to drafts kept from before. */
import { NoteIcon } from '../components/icons';
import { useT } from '../i18n/I18nProvider';

export function ComposerHead({
  titleId,
  title,
  back,
  busy,
  onCancel,
  drafts,
}: {
  titleId: string;
  title: string;
  /** A picture is being edited or stickered, so Cancel goes back to the words. */
  back: boolean;
  busy: boolean;
  onCancel: () => void;
  /** Drafts kept from before, opened from the head's end; left out when there are none. */
  drafts: { count: number; onOpen: () => void } | null;
}): React.JSX.Element {
  const t = useT();
  return (
    <header className="cmp-head">
      <button type="button" className="cmp-cancel" onClick={onCancel} disabled={busy}>
        {back ? t('composer.back') : t('common.cancel')}
      </button>
      <h2 className="cmp-title" id={titleId}>
        {title}
      </h2>
      <span className="cmp-head-end">
        {drafts && (
          <button
            type="button"
            className="cmp-drafts glass"
            onClick={drafts.onOpen}
            disabled={busy}
            aria-label={`${t('composer.drafts')} (${drafts.count})`}
            title={t('composer.drafts')}
          >
            <NoteIcon size={20} />
            <span className="cmp-drafts-count" aria-hidden="true">
              {drafts.count}
            </span>
          </button>
        )}
      </span>
    </header>
  );
}
