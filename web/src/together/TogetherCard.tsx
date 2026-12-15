import { Link } from 'react-router-dom';
import { goalShare, type TogetherView } from '@kurda/shared';
import { useLocale, useT } from '../i18n/I18nProvider';
import { useApiGet } from '../lib/useApi';
import { goalLine } from './words';
import './together.css';

/**
 * Learning together on the Learn page, shown only while there is something to see: an ask to answer, a circle's goal
 * this week, or a friend's milestone not cheered yet. The way in when there is nothing is the Learn tools' button.
 */
export function TogetherCard(): React.JSX.Element | null {
  const t = useT();
  const locale = useLocale();
  const { data } = useApiGet<TogetherView>('/me/together');
  // An answer without the lists (a server that does not know learning together yet) shows nothing rather than failing.
  const circles = Array.isArray(data?.circles) ? data.circles : [];
  const milestones = Array.isArray(data?.milestones) ? data.milestones : [];
  const number = (n: number) => new Intl.NumberFormat(locale).format(n);
  const asked = circles.find((c) => c.asked);
  const circle = circles.find((c) => !c.asked);
  const uncheered = milestones.some((m) => m.mine === null);
  if (!asked && !circle && !uncheered) return null;

  const collect = circles.some((c) => c.goal.claimable || c.last?.claimable);
  const line = asked
    ? asked.askedBy
      ? t('together.asked', { name: asked.askedBy })
      : t('together.askedSomeone')
    : circle
      ? circle.goal.done
        ? t('together.done')
        : goalLine(circle.goal, t, number)
      : t('together.card.cheer');
  return (
    <Link to="/app/together" className={`together-strip${asked || collect ? ' is-news' : ''}`}>
      <span className="together-strip-title">{t('together.eyebrow')}</span>
      <span className="together-strip-line">{line}</span>
      {circle && !asked && (
        <span className="together-bar together-strip-bar" aria-hidden="true">
          <span className="together-bar-fill" style={{ inlineSize: `${Math.round(goalShare(circle.goal) * 100)}%` }} />
        </span>
      )}
    </Link>
  );
}

/** The way to learning together from the Friends page: friends are who a circle is made of. */
export function TogetherLink(): React.JSX.Element {
  const t = useT();
  return (
    <Link to="/app/together" className="together-strip together-link">
      <span className="together-strip-line">{t('together.eyebrow')}</span>
      <span className="together-strip-title">{t('together.card.sub')}</span>
    </Link>
  );
}
