/** The composer's foot while writing: its tools, why Post is waiting or was refused, and the hidden file picker. */
import { useRef } from 'react';
import { LinkIcon, PhotoIcon, StickerIcon, TextIcon } from '../components/icons';
import { useT } from '../i18n/I18nProvider';
import type { ApiError } from '../lib/types';
import { SendError } from '../reports/SendError';
import { accountLimitOf, composerErrorText } from './errors';
import type { ComposerPicture } from './PictureTiles';

export function ComposerFoot({
  whyId,
  pictures,
  maxPictures,
  busy,
  reserving,
  showTitle,
  onTitle,
  showSource,
  onSource,
  sheetOpen,
  onStickers,
  blocker,
  error,
  onFiles,
}: {
  /** The id of the line saying why Post is not ready, which Post points to. */
  whyId: string;
  pictures: readonly ComposerPicture[];
  maxPictures: number;
  busy: boolean;
  reserving: boolean;
  showTitle: boolean;
  onTitle: () => void;
  showSource: boolean;
  onSource: () => void;
  /** The paper's sticker tray is open, for a post without pictures. */
  sheetOpen: boolean;
  onStickers: () => void;
  blocker: string | null;
  error: ApiError | null;
  onFiles: (files: File[]) => void;
}): React.JSX.Element {
  const t = useT();
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <footer className="cmp-foot">
      <div className="cmp-tools" role="toolbar" aria-label={t('composer.tools')}>
        <button
          type="button"
          className="cmp-tool"
          onClick={() => fileRef.current?.click()}
          disabled={pictures.length >= maxPictures || busy || reserving}
          aria-label={t('composer.addPicture', { n: pictures.length, max: maxPictures })}
          title={t('composer.addPicture', { n: pictures.length, max: maxPictures })}
        >
          <PhotoIcon size={20} />
        </button>
        <button
          type="button"
          className={`cmp-tool${showTitle ? ' is-on' : ''}`}
          aria-pressed={showTitle}
          aria-label={t('composer.addTitle')}
          title={t('composer.addTitle')}
          onClick={onTitle}
        >
          <TextIcon size={20} />
        </button>
        <button
          type="button"
          className={`cmp-tool${showSource ? ' is-on' : ''}`}
          aria-pressed={showSource}
          aria-label={t('composer.addSource')}
          title={t('composer.addSource')}
          onClick={onSource}
        >
          <LinkIcon size={20} />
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
          <StickerIcon size={20} />
        </button>
      </div>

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
    </footer>
  );
}
