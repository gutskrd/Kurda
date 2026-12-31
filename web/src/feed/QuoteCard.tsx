/**
 * A quoted post as a small card inside another: who wrote it and when, its title and opening lines, a thumbnail of its
 * first picture, and a chip when it carries a poll. A quoted post that was taken down, or is hidden from this reader,
 * keeps the frame and says so. Only one level is ever drawn, since the API sends no quote inside a quote.
 */
import { Link } from 'react-router-dom';
import type { PostQuoteView } from '@kurda/shared';
import { Avatar } from '../components/Avatar';
import { CloseButton } from '../components/CloseButton';
import { PollIcon } from '../components/icons';
import { madeBy, makersOf } from '../library/makers';
import { useDigits, useI18n, useT } from '../i18n/I18nProvider';
import { fullDate, postAge } from './postAge';
import './postAnswers.css';

export function QuoteCard({
  quote,
  linked = true,
  onRemove,
  busy = false,
}: {
  quote: PostQuoteView;
  /** Opens the quoted post when pressed; the composer shows it without leaving. */
  linked?: boolean;
  /** Takes the quote off a post being written. */
  onRemove?: () => void;
  /** Still being fetched, in the composer. */
  busy?: boolean;
}): React.JSX.Element {
  const t = useT();
  const digits = useDigits();
  const { locale } = useI18n();
  const remove = onRemove && <CloseButton className="qcard-remove" label={t('composer.quote.remove')} onClick={onRemove} />;
  const frame = `qcard${onRemove ? ' has-remove' : ''}`;

  if (quote.gone) {
    return (
      <div className={`${frame} is-gone`}>
        <p className="qcard-gone">{busy ? t('common.loading') : t('quote.gone')}</p>
        {remove}
      </div>
    );
  }

  const together = makersOf(quote);
  const [author = quote.author] = together ?? [];
  const name = madeBy(quote, t);
  const inner = (
    <>
      <span className="qcard-main">
        <span className="qcard-head">
          <Avatar url={author.unavailable ? null : author.avatarUrl} glyphSize={12} />
          <span className="qcard-name" dir="auto">
            {name}
          </span>
          {!author.unavailable && !together && <span className="qcard-handle">@{author.username}</span>}
          <span className="qcard-dot" aria-hidden="true">
            ·
          </span>
          <time className="qcard-when" dateTime={quote.at} title={fullDate(quote.at, locale)}>
            {postAge(quote.at, t, locale)}
          </time>
        </span>
        {quote.title && (
          <span className="qcard-title" dir="auto">
            {quote.title}
          </span>
        )}
        {quote.excerpt && (
          <span className="qcard-text" dir="auto">
            {quote.excerpt}
          </span>
        )}
        {quote.poll && (
          <span className="qcard-chip">
            <PollIcon size={14} />
            {t('poll.label')}
          </span>
        )}
      </span>
      {quote.image && (
        <span className="qcard-thumb">
          <img src={quote.image.url} alt={quote.image.alt ?? ''} loading="lazy" decoding="async" />
          {quote.pictures > 1 && (
            <span className="qcard-more" aria-hidden="true">
              {digits(`+${quote.pictures - 1}`)}
            </span>
          )}
        </span>
      )}
    </>
  );

  return linked && !onRemove ? (
    <Link to={`/app/library/${quote.id}`} className="qcard">
      {inner}
    </Link>
  ) : (
    <div className={frame}>
      {inner}
      {remove}
    </div>
  );
}
