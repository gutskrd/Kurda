/**
 * Why a one-phone deal could not be made, said truthfully: today's free round already played (with when the next one
 * comes, and Hevalo+ only for a known adult who could join), or the given sentence for anything else. The same notice
 * stands on a solo game's start once its free round is played.
 */
import { Link } from 'react-router-dom';
import { DAILY_PLAY_USED } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { plusOfferAllowed } from '../gifts/nudges';
import { useLocale, useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { describeError } from '../lib/api';
import type { ApiError } from '../lib/types';
import { PLUS_PAGE_OPEN } from '../plus/open';

/** A refused deal: the server's error where there was one, and the sentence to show when it is not the daily limit. */
export interface DealRefusal {
  error: ApiError | null;
  otherwise: MessageKey;
}

/** `className` is the page's own style for a failed load, so that reads like the page's other notices. */
export function DealRefused({ refusal, className = 'party-hint' }: { refusal: DealRefusal; className?: string }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  if (refusal.error?.code === DAILY_PLAY_USED) return <DailyRoundUsed text={describeError(refusal.error, t, locale)} />;
  return (
    <p className={className} role="alert">
      {t(refusal.otherwise)}
    </p>
  );
}

/** Today's free round is played: not a fault, so said calmly, with when the next comes and the way to play on. */
export function DailyRoundUsed({ text }: { text: string }): React.JSX.Element {
  const t = useT();
  const { user } = useAuth();
  return (
    <div className="msg deal-refused" role="status">
      <p>{text}</p>
      {PLUS_PAGE_OPEN && plusOfferAllowed(user) && (
        <div className="msg-actions">
          <Link to="/app/plus" className="btn btn-secondary btn-sm">
            {t('games.daily.plus')}
          </Link>
        </div>
      )}
    </div>
  );
}
