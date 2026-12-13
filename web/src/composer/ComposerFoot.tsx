/**
 * The composer's tools, under the words as a row of plain glyphs, and its foot above the keyboard: why Post is waiting
 * or was refused, the words used against those allowed, and Post.
 */
import { useRef, useState } from 'react';
import { WhyBubble } from '../components/Button';
import { wholeCount } from '../components/Count';
import { PhotoIcon, LinkIcon, StickerIcon } from '../components/icons';
import { useLocale, useT } from '../i18n/I18nProvider';
import type { ApiError } from '../lib/types';
import { SendError } from '../reports/SendError';
import { accountLimitOf, composerErrorText } from './errors';
import type { ComposerPicture } from './PictureTiles';

export function ComposerTools({
  pictures,
  maxPictures,
  busy,
  reserving,
  showSource,
  onSource,
  sheetOpen,
  onStickers,
  onFiles,
}: {
  pictures: readonly ComposerPicture[];
  maxPictures: number;
  busy: boolean;
  reserving: boolean;
  showSource: boolean;
  onSource: () => void;
  /** The paper's sticker tray is open, for a post without pictures. */
  sheetOpen: boolean;
  onStickers: () => void;
  onFiles: (files: File[]) => void;
}): React.JSX.Element {
  const t = useT();
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div className="cmp-tools" role="toolbar" aria-label={t('composer.tools')}>
      <button
        type="button"
        className="cmp-tool"
        onClick={() => fileRef.current?.click()}
        disabled={pictures.length >= maxPictures || busy || reserving}
        aria-label={t('composer.addPicture', { n: pictures.length, max: maxPictures })}
        title={t('composer.addPicture', { n: pictures.length, max: maxPictures })}
      >
        <PhotoIcon size={22} />
      </button>
      <button
        type="button"
        className={`cmp-tool${sheetOpen && pictures.length === 0 ? ' is-on' : ''}`}
        aria-pressed={pictures.length === 0 ? sheetOpen : undefined}
        aria-label={t('composer.addStickers')}
        title={t('composer.addStickers')}
        onClick={onStickers}
        disabled={busy || (pictures.length > 0 && !pictures.some((p) => p.previewUrl))}
      >
        <StickerIcon size={22} />
      </button>
      <button
        type="button"
        className={`cmp-tool${showSource ? ' is-on' : ''}`}
        aria-pressed={showSource}
        aria-label={t('composer.addSource')}
        title={t('composer.addSource')}
        onClick={onSource}
      >
        <LinkIcon size={22} />
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        aria-label={t('picture.file')}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          onFiles(files);
        }}
      />
    </div>
  );
}

export function ComposerFoot({
  whyId,
  titleId,
  maxPictures,
  busy,
  blocker,
  error,
  count,
  post,
}: {
  /** The id of the line saying why Post is not ready, which Post points to. */
  whyId: string;
  titleId: string;
  maxPictures: number;
  busy: boolean;
  blocker: string | null;
  error: ApiError | null;
  /** The words used and allowed. */
  count: { used: number; max: number };
  post: {
    label: string;
    ready: boolean;
    /** Why an empty box cannot be posted, said when Post is pressed. */
    emptyWhy: string | null;
    onPost: () => void;
    onEmpty: () => void;
  };
}): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const postRef = useRef<HTMLButtonElement>(null);
  const [postAsked, setPostAsked] = useState(0);
  const left = count.max - count.used;
  return (
    <footer className="cmp-foot">
      {/* One live region each, so nothing is read twice: why Post is not ready (polite) and a refusal (assertive). */}
      <div className="cmp-why-wrap">
        <p className="cmp-why" id={whyId} role="status">
          {blocker ?? ''}
        </p>
        {error &&
          (accountLimitOf(error) ? (
            <SendError error={error} className="cmp-why" />
          ) : (
            <p className="cmp-why cmp-why-error" role="alert">
              {composerErrorText(error, t, maxPictures)}
            </p>
          ))}
      </div>

      <div className="cmp-foot-row">
        {/* Always in sight while writing, as the server counts; read as what is left rather than as a fraction. */}
        <p className={`cmp-count${left < 0 ? ' cmp-over' : ''}`} data-testid="composer-count">
          <span aria-hidden="true">{t('composer.charCount', { n: wholeCount(count.used, locale), max: wholeCount(count.max, locale) })}</span>
          <span className="sr-only">
            {left < 0 ? t('composer.charsOver', { n: wholeCount(-left, locale) }) : t('composer.charsLeft', { n: wholeCount(left, locale) })}
          </span>
        </p>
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
          aria-describedby={blocker ? whyId : post.emptyWhy ? `${titleId}-empty` : undefined}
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
      </div>
    </footer>
  );
}
