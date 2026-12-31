import { useState } from 'react';
import { roadTitleShown, type GoalOption, type RoadView } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { LinkButton } from '../components/Button';
import { CloseIcon, EditIcon } from '../components/icons';
import { useLocale, useT } from '../i18n/I18nProvider';
import { RoadSeal } from './RoadSeal';
import { FOR_WORDS, GOAL_WORDS } from './words';
import './road.css';

/**
 * The learner's own road at the head of Learn: their seal, the name they gave it, and what they chose (lessons a day,
 * who it is for). `sealed` presses the seal in as the card arrives, the first time it is shown after /start.
 */
export function RoadCard({
  road,
  goal,
  onEdit,
  sealed = false,
}: {
  road: Pick<RoadView, 'name' | 'title' | 'for'>;
  goal: GoalOption | null;
  onEdit?: () => void;
  sealed?: boolean;
}): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const meta = [goal ? t(GOAL_WORDS[goal].label) : null, t(FOR_WORDS[road.for])].filter(Boolean).join(' · ');
  return (
    <section className={`road-card${sealed ? ' is-sealed' : ''}`} aria-label={t('road.label')}>
      <RoadSeal name={road.name} className="road-card-seal" />
      <div className="road-card-text">
        <h2 className="road-card-title">{roadTitleShown(road, locale)}</h2>
        <p className="road-card-meta">{meta}</p>
      </div>
      {onEdit && (
        <button type="button" className="icon-btn road-card-edit" aria-label={t('road.edit')} title={t('road.edit')} onClick={onEdit}>
          <EditIcon size={20} />
        </button>
      )}
    </section>
  );
}

const HIDDEN_KEY = 'hevalo.roadInvite.hidden';

function inviteHidden(userId: string | undefined): boolean {
  try {
    return userId !== undefined && localStorage.getItem(HIDDEN_KEY) === userId;
  } catch {
    return false;
  }
}

/**
 * For someone who has not built a road yet: an empty seal and one way to build it (/start). Put away once, it stays
 * away in this browser for that account.
 */
export function RoadInvite(): React.JSX.Element | null {
  const t = useT();
  const { user } = useAuth();
  const [hidden, setHidden] = useState(() => inviteHidden(user?.id));
  if (hidden || !user) return null;
  const hide = (): void => {
    try {
      localStorage.setItem(HIDDEN_KEY, user.id);
    } catch {
      // Nowhere to keep it: it is away until the page is opened again.
    }
    setHidden(true);
  };
  return (
    <section className="road-card road-invite" aria-labelledby="road-invite-title">
      <RoadSeal name="" className="road-card-seal" />
      <div className="road-card-text">
        <h2 className="road-card-title" id="road-invite-title">
          {t('road.invite.title')}
        </h2>
        <p className="road-card-meta">{t('road.invite.body')}</p>
      </div>
      <LinkButton to="/start" size="sm" className="road-invite-go">
        {t('road.invite.go')}
      </LinkButton>
      <button type="button" className="icon-btn road-card-edit road-invite-hide" aria-label={t('road.invite.hide')} title={t('road.invite.hide')} onClick={hide}>
        <CloseIcon size={18} />
      </button>
    </section>
  );
}
