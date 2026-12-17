import { ZAGROSIAN_MARK, ZAGROSIAN_URL, ZAGROSIAN_VIEWBOX } from '../brand/zagrosian';
import { useT } from '../i18n/I18nProvider';

/**
 * The maker's imprint in the bottom bar, at the copyright line's weight, the words brightening on hover. The mark is the
 * company's own, the white star in its black tile, the same in both themes. The company name is not translated.
 */
export function ZagrosianCredit(): React.JSX.Element {
  const t = useT();
  return (
    <a className="by-zagrosian" href={ZAGROSIAN_URL} target="_blank" rel="noreferrer noopener">
      <span>{t('footer.byZagrosian')}</span>
      <span className="by-zagrosian-mark" aria-hidden="true">
        <svg viewBox={ZAGROSIAN_VIEWBOX} focusable="false">
          <path d={ZAGROSIAN_MARK} />
        </svg>
      </span>
    </a>
  );
}
