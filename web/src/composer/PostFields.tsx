/** The composer's optional fields: a title with the kind of post it makes, and where the words come from. */
import { useId } from 'react';
import { POST_SOURCE_MAX, POST_TITLE_MAX, postTextLength, type WrittenPostType } from '@kurda/shared';
import { useDigits, useT } from '../i18n/I18nProvider';
import { textDir } from './textDir';

/** A title, which makes the post a çîrok, or a helbest when chosen. */
export function TitleField({
  title,
  onTitle,
  type,
  onType,
  onKeyDown,
  inputRef,
}: {
  title: string;
  onTitle: (title: string) => void;
  type: WrittenPostType | null;
  onType: (type: WrittenPostType | null) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => void;
  /** The title box, for the composer to focus when the title is added from its menu. */
  inputRef?: React.Ref<HTMLInputElement>;
}): React.JSX.Element {
  const t = useT();
  const digits = useDigits();
  const id = useId();
  const left = POST_TITLE_MAX - postTextLength(title);
  return (
    <div className="cmp-field">
      <label className="cmp-label" htmlFor={id}>
        {t('post.title')}
      </label>
      <input
        ref={inputRef}
        id={id}
        dir={textDir(title)}
        className="input cmp-input cmp-title-input"
        value={title}
        placeholder={t('post.titlePlaceholder')}
        onChange={(e) => onTitle(e.target.value)}
        onKeyDown={onKeyDown}
        aria-invalid={left < 0}
      />
      {left < 20 && <span className={`cmp-count${left < 0 ? ' cmp-over' : ''}`}>{digits(left)}</span>}
      <fieldset className="cmp-kind">
        <legend className="sr-only">{t('post.kind')}</legend>
        {(['story', 'poem'] as const).map((k) => (
          <label key={k} className={`cmp-kind-option${(k === 'poem' ? type === 'poem' : type !== 'poem') ? ' is-on' : ''}`}>
            <input
              type="radio"
              name={`${id}-kind`}
              checked={k === 'poem' ? type === 'poem' : type !== 'poem'}
              onChange={() => onType(k === 'poem' ? 'poem' : null)}
            />
            {k === 'poem' ? t('civak.kind.poem') : t('civak.kind.story')}
          </label>
        ))}
      </fieldset>
    </div>
  );
}

/** Where the words or pictures come from. */
export function SourceField({
  source,
  onSource,
  onKeyDown,
  inputRef,
}: {
  source: string;
  onSource: (source: string) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => void;
  /** The source box, for the composer to focus when it is added from its menu. */
  inputRef?: React.Ref<HTMLInputElement>;
}): React.JSX.Element {
  const t = useT();
  const digits = useDigits();
  const id = useId();
  const left = POST_SOURCE_MAX - postTextLength(source);
  return (
    <div className="cmp-field">
      <label className="cmp-label" htmlFor={id}>
        {t('composer.source')}
      </label>
      <input
        ref={inputRef}
        id={id}
        dir={textDir(source)}
        className="input cmp-input"
        value={source}
        placeholder={t('composer.sourcePlaceholder')}
        onChange={(e) => onSource(e.target.value)}
        onKeyDown={onKeyDown}
        aria-invalid={left < 0}
      />
      {left < 20 && <span className={`cmp-count${left < 0 ? ' cmp-over' : ''}`}>{digits(left)}</span>}
    </div>
  );
}
