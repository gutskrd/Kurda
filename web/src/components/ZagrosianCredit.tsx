import { ZAGROSIAN_URL, ZAGROSIAN_WORDMARK, ZAGROSIAN_WORDMARK_VIEWBOX } from '@kurda/shared/src/brand/zagrosian';
import { useT } from '../i18n/I18nProvider';

/**
 * The maker's imprint in the bottom bar: the translated words at the copyright line's weight, brightening on hover, with
 * the company's wordmark standing where the sentence names it, so every language keeps its own word order. The wordmark
 * is never set in a typeface and never translated; it reads as "Zagrosian" to a screen reader.
 */
export function ZagrosianCredit(): React.JSX.Element {
  const t = useT();
  const [before = '', after = ''] = t('footer.byZagrosian').split('{zagrosian}');
  return (
    <a className="by-zagrosian" href={ZAGROSIAN_URL} target="_blank" rel="noreferrer noopener">
      <span className="by-zagrosian-line">
        {before}
        <svg className="by-zagrosian-name" viewBox={ZAGROSIAN_WORDMARK_VIEWBOX} role="img" aria-label="Zagrosian" focusable="false">
          <path d={ZAGROSIAN_WORDMARK} />
        </svg>
        {after}
      </span>
    </a>
  );
}
