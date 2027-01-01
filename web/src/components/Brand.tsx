import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '../i18n/I18nProvider';
import { HevaloName } from './HevaloName';

/**
 * Whether the deer has risen in this tab already, on the page drawn ahead (prerender/) too; the bar redraws after every
 * lesson, and should not animate each time.
 */
let arrived = typeof document !== 'undefined' && document.querySelector('.brand.is-arriving') !== null;

/** The deer rises again with the next page: each of the pages drawn ahead is somebody's first. */
export function greetAgain(): void {
  arrived = false;
}

/** The Hevalo wordmark and the deer, linking home; with `to` null it is only the name, as where there is no home to go to. */
export function Brand({ to = '/' }: { to?: string | null }): React.JSX.Element {
  const t = useT();
  // Decided on the first draw and kept, so a re-render does not cut the entrance short.
  const [arriving] = useState(() => {
    const first = !arrived;
    arrived = true;
    return first;
  });
  const inner = (
    <>
      {/* Its drawn size, so the bar keeps its room while the picture loads; styles/layout.css sizes it. */}
      <img className="brand-mark" src="/logo-mark.png" width={30} height={30} alt="" aria-hidden="true" />
      <span>
        <HevaloName size={16} />
      </span>
    </>
  );
  const className = `brand${arriving ? ' is-arriving' : ''}`;
  if (to === null) return <span className={className}>{inner}</span>;
  return (
    <Link to={to} className={className} aria-label={t('brand.home')}>
      {inner}
    </Link>
  );
}
