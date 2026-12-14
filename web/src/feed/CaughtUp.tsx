import { Button, LinkButton } from '../components/Button';
import { CheckIcon } from '../components/icons';
import { useT } from '../i18n/I18nProvider';

/**
 * What the caught-up line offers besides the older posts: an adult who has not learned today is offered today's lesson,
 * and anyone not known to be an adult is told it is a good place to stop, with the older posts behind one press.
 */
export type CaughtUpOffer = 'lesson' | 'rest' | null;

/** Where For you's last days end on the wall: a quiet line saying so, with the older posts under it, newest first. */
export function CaughtUp({ offer = null, onOlder }: { offer?: CaughtUpOffer; onOlder?: () => void }): React.JSX.Element {
  const t = useT();
  return (
    <div className="feed-caught-up">
      <span className="feed-caught-up-mark" aria-hidden="true">
        <CheckIcon size={20} />
      </span>
      <h2 className="feed-caught-up-title">{t('feed.caughtUp.title')}</h2>
      <p className="feed-caught-up-body">
        {offer === 'rest' ? t('feed.caughtUp.rest') : offer === 'lesson' ? t('feed.caughtUp.lesson') : t('feed.caughtUp.body')}
      </p>
      {offer === 'lesson' && (
        <LinkButton size="sm" className="feed-caught-up-action" to="/app/learn/next" state={{ from: '/app' }}>
          {t('learn.continue')}
        </LinkButton>
      )}
      {offer === 'rest' && onOlder && (
        <Button variant="secondary" size="sm" className="feed-caught-up-action" onClick={onOlder}>
          {t('feed.caughtUp.older')}
        </Button>
      )}
    </div>
  );
}
