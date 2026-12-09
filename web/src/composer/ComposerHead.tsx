/** The composer's head: Cancel or Back, what is being written with how much room is left, and Post. */
import { useRef, useState } from 'react';
import { WhyBubble } from '../components/Button';
import { wholeCount } from '../components/Count';
import { useLocale, useT } from '../i18n/I18nProvider';

export function ComposerHead({
  titleId,
  title,
  back,
  busy,
  onCancel,
  count,
  post,
}: {
  titleId: string;
  title: string;
  /** A picture is being edited or stickered, so Cancel goes back to the words. */
  back: boolean;
  busy: boolean;
  onCancel: () => void;
  /** The words used and allowed, shown while writing. */
  count: { used: number; max: number } | null;
  /** Post, left out while a picture is being edited or stickered. */
  post: {
    label: string;
    ready: boolean;
    /** Why an empty box cannot be posted, said when Post is pressed. */
    emptyWhy: string | null;
    /** The line under the box says why Post is not ready. */
    blocked: boolean;
    onPost: () => void;
    onEmpty: () => void;
  } | null;
}): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const postRef = useRef<HTMLButtonElement>(null);
  const [postAsked, setPostAsked] = useState(0);
  const left = count ? count.max - count.used : 0;
  return (
    <header className="cmp-head">
      <button type="button" className="cmp-cancel" onClick={onCancel} disabled={busy}>
        {back ? t('composer.back') : t('common.cancel')}
      </button>
      <div className="cmp-heading">
        <h2 className="cmp-title" id={titleId}>
          {title}
        </h2>
        {count && (
          // Always in sight while writing, as the server counts; read as what is left rather than as a fraction.
          <p className={`cmp-count${left < 0 ? ' cmp-over' : ''}`} data-testid="composer-count">
            <span aria-hidden="true">{t('composer.charCount', { n: wholeCount(count.used, locale), max: wholeCount(count.max, locale) })}</span>
            <span className="sr-only">
              {left < 0 ? t('composer.charsOver', { n: wholeCount(-left, locale) }) : t('composer.charsLeft', { n: wholeCount(left, locale) })}
            </span>
          </p>
        )}
      </div>
      {post && (
        <>
          <button
            ref={postRef}
            type="button"
            className={`cmp-post${post.emptyWhy ? ' is-why' : ''}${busy ? ' is-busy' : ''}`}
            onClick={() => {
              if (post.emptyWhy) {
                setPostAsked((n) => n + 1);
                post.onEmpty();
                return;
              }
              post.onPost();
            }}
            disabled={!post.ready && !post.emptyWhy && !busy}
            aria-disabled={post.emptyWhy || busy ? true : undefined}
            aria-busy={busy ? true : undefined}
            aria-label={busy ? t('post.submitting') : undefined}
            aria-describedby={post.blocked ? `${titleId}-why` : post.emptyWhy ? `${titleId}-empty` : undefined}
          >
            <span className="btn-face">{post.label}</span>
            {busy && <span className="btn-spinner" aria-hidden="true" />}
          </button>
          {post.emptyWhy && (
            <span id={`${titleId}-empty`} hidden>
              {post.emptyWhy}
            </span>
          )}
          {post.emptyWhy && postAsked > 0 && <WhyBubble key={postAsked} anchor={postRef} text={post.emptyWhy} onGone={() => setPostAsked(0)} />}
        </>
      )}
    </header>
  );
}
