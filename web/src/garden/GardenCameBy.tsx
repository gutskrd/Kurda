import { Link } from 'react-router-dom';
import type { GardenVisitNote } from '@kurda/shared';
import { HeartIcon, WaterIcon } from '../components/icons';
import { useT } from '../i18n/I18nProvider';
import { REACTION_WORDS } from './names';

/**
 * The friends who came by the learner's garden since they last looked: who came, what they said and whether they
 * watered, each with a way to visit back. Marking them read, or visiting back, puts the card away.
 */
export function GardenCameBy({ visits, onRead }: { visits: readonly GardenVisitNote[]; onRead: () => void }): React.JSX.Element {
  const t = useT();
  const what = (v: GardenVisitNote): string => {
    const word = v.reaction ? t(REACTION_WORDS[v.reaction]) : null;
    if (v.watered) return word ? t('garden.came.wateredSaid', { word }) : t('garden.came.watered');
    return word ? t('garden.came.said', { word }) : '';
  };
  return (
    <section className="garden-came" aria-labelledby="garden-came-title">
      <div className="garden-came-head">
        <h2 id="garden-came-title" className="garden-came-title">
          {t('garden.came.title')}
        </h2>
        <button type="button" className="link-button garden-came-read" onClick={onRead}>
          {t('garden.came.read')}
        </button>
      </div>
      <ul className="garden-came-list">
        {visits.map((v) => (
          <li key={`${v.id}:${v.at}`} className="garden-came-row">
            <span className={`garden-came-mark${v.watered ? ' is-water' : ''}`} aria-hidden="true">
              {v.watered ? <WaterIcon size={18} /> : <HeartIcon size={18} />}
            </span>
            <span className="garden-came-words">
              <span className="garden-came-name">{v.name}</span>
              <span className="garden-came-what">{what(v)}</span>
            </span>
            <Link to={`/app/gardens/${encodeURIComponent(v.id)}`} className="btn btn-secondary btn-sm garden-came-back" onClick={onRead}>
              {t('garden.came.back')}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
