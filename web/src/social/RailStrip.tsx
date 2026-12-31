import { unreadLabel } from '@kurda/shared';
import { ChatsIcon, GameIcon, UsersIcon } from '../components/icons';
import type { SocialRailData } from './useSocialRail';
import { useDigits, useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';

/** One rung of the strip: what it stands for, and how many. */
interface Rung {
  key: string;
  /** A catalogue key, since this is built by a pure function with no language to hand. */
  labelKey: MessageKey;
  count: number;
  icon: React.JSX.Element;
}

/** What the strip shows, from the same answer the open rail renders; separate so the mapping can be tested directly. */
export function rungs(data: SocialRailData): Rung[] {
  const playing = data.friends.filter((f) => f.activity).length;
  const online = data.friends.filter((f) => f.online && !f.activity).length;
  return [
    { key: 'playing', labelKey: 'rail.inAGame', count: playing, icon: <GameIcon size={20} /> },
    { key: 'online', labelKey: 'rail.friendsOnline', count: online, icon: <UsersIcon size={20} /> },
    { key: 'groups', labelKey: 'rail.groups', count: data.unread.groups, icon: <ChatsIcon size={20} /> },
  ];
}

/** The rail collapsed to a column of icons with counts; each rung opens the rail again. */
export function RailStrip({
  data,
  onExpand,
}: {
  data: SocialRailData;
  onExpand: () => void;
}): React.JSX.Element {
  const t = useT();
  const digits = useDigits();
  return (
    <div className="rail-strip">
      {rungs(data).map((r) => (
        <button
          key={r.key}
          type="button"
          className="rail-rung"
          onClick={onExpand}
          title={t('rail.rungTitle', { label: t(r.labelKey), count: r.count })}
          aria-label={t('rail.rungOpen', { label: t(r.labelKey), count: r.count })}
        >
          {r.icon}
          {r.count > 0 && <span className="rail-badge rail-rung-count">{digits(unreadLabel(r.count))}</span>}
        </button>
      ))}
    </div>
  );
}
