import { useId } from 'react';
import { Link } from 'react-router-dom';
import type { GardenGlimpse } from '@kurda/shared';
import { useLocale, useT } from '../i18n/I18nProvider';
import { LinkButton } from '../components/Button';
import { ChevronIcon, GemIcon } from '../components/icons';
import { wholeCount } from '../components/Count';
import { GardenEmblem } from '../garden/ProfileGarden';
import { useGarden } from '../garden/useGarden';
import './yours.css';

/**
 * The garden in the Shop: its emblem, the gems held, and the way to its seed shop, where gems buy seeds, trees and
 * things. Buying happens in the garden itself, so a new thing lands where the learner can see and move it.
 */
export function YourGarden(): React.JSX.Element | null {
  const t = useT();
  const locale = useLocale();
  const headingId = useId();
  const { answer } = useGarden();
  const garden = answer?.garden ?? null;
  // Shown once the garden has answered: signed out, or on a server without gardens, there is no way to one.
  if (!garden) return null;
  const glimpse: GardenGlimpse = {
    level: garden.level,
    things: garden.things.flatMap((x) => (x.u === null || x.v === null ? [] : [{ kind: x.kind, u: x.u, v: x.v, stage: x.stage, ready: x.ready }])),
  };
  return (
    <section className="yours" aria-labelledby={headingId}>
      <div className="yours-head">
        <h2 className="item-section-title" id={headingId}>
          {t('garden.eyebrow')}
        </h2>
        <Link className="yours-link" to="/app/garden">
          {t('garden.profile.title')}
          <ChevronIcon size={14} className="yours-link-chevron" />
        </Link>
      </div>
      <div className="yours-card yours-garden">
        <GardenEmblem garden={glimpse} size={72} />
        <div className="yours-garden-text">
          <p className="yours-title">{t('garden.shop.title')}</p>
          <p className="yours-lead">{t('garden.shop.sub')}</p>
          <div className="yours-garden-row">
            <span className="yours-garden-gems">
              <GemIcon size={18} />
              {t('garden.gems', { count: wholeCount(garden.gewher, locale) })}
            </span>
            <LinkButton to="/app/garden?seeds=1" size="sm">
              {t('garden.shop')}
            </LinkButton>
          </div>
        </div>
      </div>
    </section>
  );
}
