import { useState } from 'react';
import { Link } from 'react-router-dom';
import { SORANI_ROAD_OPEN } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { CloseIcon } from '../components/icons';
import { useT } from '../i18n/I18nProvider';
import './road.css';

const HIDDEN_KEY = 'hevalo.soraniNote.hidden';

function noteHidden(userId: string): boolean {
  try {
    return localStorage.getItem(HIDDEN_KEY) === userId;
  } catch {
    return false;
  }
}

/**
 * Under the road of someone who asked for Soranî, while Soranî has no lesson road (shared `SORANI_ROAD_OPEN`): that
 * their lessons are Kurmancî meanwhile, and the ways into the Soranî that is ready, each opening in Soranî. Put away
 * once, it stays away in this browser for that account.
 */
export function SoraniNote(): React.JSX.Element | null {
  const t = useT();
  const { user } = useAuth();
  // Read on each render, since the account arrives after the first one.
  const [hiddenNow, setHiddenNow] = useState(false);
  if (SORANI_ROAD_OPEN || !user || user.road?.dialect !== 'ckb' || hiddenNow || noteHidden(user.id)) return null;
  const hide = (): void => {
    try {
      localStorage.setItem(HIDDEN_KEY, user.id);
    } catch {
      // Nowhere to keep it: it is away until the page is opened again.
    }
    setHiddenNow(true);
  };
  return (
    <section className="road-card sorani-note" aria-labelledby="sorani-note-title">
      <div className="road-card-text">
        <h2 className="road-card-title" id="sorani-note-title">
          {t('learn.sorani.title')}
        </h2>
        <p className="road-card-meta">{t('learn.sorani.body')}</p>
        <p className="sorani-note-links">
          <Link to="/app/alphabet?script=ckb" className="reach-line">
            {t('learn.sorani.letters')}
          </Link>
          <Link to="/app/learn/stories" className="reach-line">
            {t('learn.view.stories')}
          </Link>
          <Link to="/app/games" className="reach-line">
            {t('games.title')}
          </Link>
        </p>
      </div>
      <button type="button" className="icon-btn road-card-edit sorani-note-hide" aria-label={t('common.close')} title={t('common.close')} onClick={hide}>
        <CloseIcon size={18} />
      </button>
    </section>
  );
}
