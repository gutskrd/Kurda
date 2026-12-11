import { Link } from 'react-router-dom';
import { gardenEmblem, type GardenGlimpse } from '@kurda/shared';
import { useLocale, useT } from '../i18n/I18nProvider';
import { GardenScene, pictureUrl } from './GardenScene';
import { gardenLabel } from './names';
import './garden.css';

/** The picture a garden is known by, its most grown tree, small enough for a badge row or a card. */
export function GardenEmblem({ garden, size }: { garden: GardenGlimpse | null; size: number }): React.JSX.Element {
  const emblem = garden ? gardenEmblem(garden) : null;
  return <img className="garden-emblem" src={pictureUrl(emblem ?? 'beru-0')} alt="" width={size} height={size} draggable={false} />;
}

/**
 * A garden on a profile, drawn as its owner sees it but without anything to tap: "your garden", linking to it, on one's
 * own profile, and called by `name` on somebody else's, shown once something stands in it. `garden` is undefined on a
 * server without gardens.
 */
export function ProfileGarden({ garden, own = false, name }: { garden: GardenGlimpse | null | undefined; own?: boolean; name?: string }): React.JSX.Element | null {
  const t = useT();
  const locale = useLocale();
  if (garden === undefined || garden === null || (garden.things.length === 0 && !own)) return null;
  const count = new Intl.NumberFormat(locale).format(garden.things.length);
  return (
    <div className="mkp-showcase-block profile-garden">
      <div className="mkp-showcase-label profile-progress-head">
        {own ? gardenLabel(t) : name ? gardenLabel(t, name) : t('garden.profile.title')}
        {own && (
          <Link to="/app/garden" className="profile-progress-link reach-line">
            {t('garden.profile.title')}
          </Link>
        )}
      </div>
      <GardenScene level={garden.level} theme={garden.theme} things={garden.things} tiles={garden.tiles} label={t('garden.profile.line', { count })} className="is-glimpse" />
    </div>
  );
}
