import { useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthCard } from '../auth/AuthCard';
import { Button } from '../components/Button';
import { DeviceIcon, ProfileIcon, TrophyIcon, UsersIcon } from '../components/icons';
import type { MessageKey } from '../i18n/en';
import { useT } from '../i18n/I18nProvider';
import { ActionBar, BarRow } from '../learn/ActionBar';

/** What an account keeps and opens, as the phone's guest offer lists them. */
const KEEPS: ReadonlyArray<{ Icon: typeof DeviceIcon; key: MessageKey }> = [
  { Icon: DeviceIcon, key: 'try.offer.progress' },
  { Icon: UsersIcon, key: 'try.offer.friends' },
  { Icon: ProfileIcon, key: 'try.offer.profile' },
  { Icon: TrophyIcon, key: 'try.offer.league' },
];

/**
 * The end of a lesson tried before an account, after the lesson's own celebration: Hevalo glad over the card, what an
 * account keeps, and three ways on, none pressed: save the progress (the claim form, /try/save), another lesson as a
 * guest, or not now. Nothing moves on by itself, and the offer never asks for money. `onAnother` is null once every
 * lesson has been played.
 */
export function SaveOffer({ onAnother }: { onAnother: (() => void) | null }): React.JSX.Element {
  const t = useT();
  const navigate = useNavigate();
  const heading = useRef<HTMLHeadingElement>(null);
  // Arriving from the results, a screen reader starts at the offer's heading.
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  return (
    <div className="lesson is-done try-offer">
      <div className="lesson-body">
        <AuthCard status="success" word="bravo">
          <div className="auth-head">
            <h1 ref={heading} tabIndex={-1}>
              {t('try.offer.title')}
            </h1>
            <p>{t('try.offer.body')}</p>
          </div>
          <ul className="try-keeps">
            {KEEPS.map(({ Icon, key }) => (
              <li key={key}>
                <span className="try-keeps-icon" aria-hidden="true">
                  <Icon size={20} />
                </span>
                {t(key)}
              </li>
            ))}
          </ul>
        </AuthCard>
      </div>
      <ActionBar>
        <BarRow
          start={
            <>
              {onAnother && (
                <Button variant="secondary" onClick={onAnother}>
                  {t('lesson.results.next')}
                </Button>
              )}
              <Link to="/" className="link-btn try-not-now">
                {t('try.offer.notNow')}
              </Link>
            </>
          }
        >
          <Button size="lg" className="lesson-bar-go" onClick={() => navigate('/try/save')}>
            {t('try.offer.save')}
          </Button>
        </BarRow>
      </ActionBar>
    </div>
  );
}
