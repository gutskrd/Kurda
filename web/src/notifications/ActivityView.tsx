import { Suspense, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/Button';
import { BellIcon, GearIcon, ReadAllIcon } from '../components/icons';
import { useT } from '../i18n/I18nProvider';
import { lazyPart } from '../lib/lazyPart';
import { useRail } from '../social/RailProvider';
import { NotificationsSkeleton } from './NotificationsSkeleton';
import { useNotificationReads } from './reads';

// The list is fetched the first time it is shown; until then the skeleton holds its place.
const NotificationList = lazyPart(() => import('./NotificationList').then((m) => m.NotificationList));

/** The notification settings page in Settings (NotificationPrefsCard). */
export const NOTIFICATION_SETTINGS_PATH = '/app/settings/notifications';

/** How many notifications wait unread: counted from the list once it is here, from the rail's tally before. */
export function useUnreadActivity(): number {
  const { data } = useRail();
  const listed = data.notifications.filter((n) => n.readAt === null).length;
  return listed || (data.notifications.length === 0 ? data.unread.notifications : 0);
}

/** The notifications themselves, or why there are none: shared by the bell's panel and the inbox's Activity. */
export function ActivityBody({ onFollow }: { onFollow?: () => void }): React.JSX.Element {
  const t = useT();
  const { data, loading, failed, refresh } = useRail();
  const reads = useNotificationReads();
  const items = data.notifications;
  if (items.length > 0) {
    return (
      <Suspense fallback={<NotificationsSkeleton />}>
        <NotificationList items={items} reads={reads} onFollow={onFollow ?? (() => undefined)} settingsTo={NOTIFICATION_SETTINGS_PATH} />
      </Suspense>
    );
  }
  if (loading) return <NotificationsSkeleton />;
  if (failed) {
    return (
      <div className="bell-state" role="alert">
        <p className="bell-state-title">{t('notifications.loadFailed')}</p>
        <Button variant="secondary" size="sm" onClick={refresh}>
          {t('common.retry')}
        </Button>
      </div>
    );
  }
  return (
    <div className="bell-state">
      <span className="bell-state-icon" aria-hidden="true">
        <BellIcon size={24} />
      </span>
      <p className="bell-state-title">{t('notifications.emptyTitle')}</p>
      <p className="bell-state-body">{t('notifications.emptyBody')}</p>
      <Link to="/app/friends" className="btn btn-secondary btn-sm" onClick={onFollow}>
        {t('play.invite.findFriends')}
      </Link>
    </div>
  );
}

/**
 * The inbox's Activity: what happened to your posts, friends and gifts, with Mark all read and the way to choose what
 * arrives. Fresh each time it is opened.
 */
export function ActivityView(): React.JSX.Element {
  const t = useT();
  const { refresh } = useRail();
  const reads = useNotificationReads();
  useEffect(() => refresh(), [refresh]);
  return (
    <section className="inbox-activity" aria-label={t('inbox.activity')}>
      <div className="inbox-activity-bar">
        <span className="bell-count">{reads.unread > 0 ? t('nav.unreadCount', { count: reads.unread }) : ''}</span>
        {reads.unread > 0 && (
          <button type="button" className="bell-read-all" onClick={() => void reads.markAllRead()}>
            <ReadAllIcon size={16} />
            {t('notifications.markAllRead')}
          </button>
        )}
        <Link to={NOTIFICATION_SETTINGS_PATH} className="icon-btn" aria-label={t('notifications.settings')} title={t('notifications.settings')}>
          <GearIcon size={20} />
        </Link>
      </div>
      <div className="inbox-activity-list">
        <ActivityBody />
      </div>
    </section>
  );
}
