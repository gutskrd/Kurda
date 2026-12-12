import { CheckIcon } from '../components/icons';
import { useT } from '../i18n/I18nProvider';

/** Where For you's last days end on the wall: a quiet line saying so, with the older posts under it, newest first. */
export function CaughtUp(): React.JSX.Element {
  const t = useT();
  return (
    <div className="feed-caught-up">
      <span className="feed-caught-up-mark" aria-hidden="true">
        <CheckIcon size={20} />
      </span>
      <h2 className="feed-caught-up-title">{t('feed.caughtUp.title')}</h2>
      <p className="feed-caught-up-body">{t('feed.caughtUp.body')}</p>
    </div>
  );
}
