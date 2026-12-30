import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '../i18n/I18nProvider';
import { HevaloName } from './HevaloName';

/** Whether the deer has risen in this tab already; the bar is drawn again on some pages, and should not animate each time. */
let arrived = false;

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
  const entrance = arriving ? ' is-arriving' : '';
  if (to === null) return <span className={`brand${entrance}`}>{inner}</span>;
  return (
    <Link to={to} className={`brand${entrance}`} aria-label={t('brand.home')}>
      {inner}
    </Link>
  );
}
