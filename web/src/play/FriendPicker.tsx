import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { PlayGame } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { Avatar } from '../components/Avatar';
import { TicketIcon } from '../components/icons';
import { SearchField } from '../components/SearchField';
import { useT } from '../i18n/I18nProvider';
import type { UserSummary } from '../lib/types';
import { ticketToneClass } from '../ui/Ticket';
import { recentFriends } from './playApi';
import '../styles/stories.css';

/** As many friends as `GET /friends` gives in one page. */
const FRIENDS_LIMIT = 500;

/**
 * Choosing friends to ask: a search, with friends asked recently on this device first and who is online marked (a dot,
 * and a word for screen readers). Checkboxes, except where only one may be asked, when choosing another swaps them. A
 * ticked friend gets a ticket by their name in the game's colour (play/InviteTickets.tsx).
 */
export function FriendPicker({
  selected,
  onChange,
  max,
  exclude = [],
  tone,
  onFriends,
}: {
  selected: readonly string[];
  onChange: (next: string[]) => void;
  max: number;
  /** Already in the game, or already asked. */
  exclude?: readonly string[];
  /** The game being asked to, whose colour a friend's ticket takes. */
  tone?: PlayGame;
  /** The friends once known, so whoever shows the tickets can name them. */
  onFriends?: (friends: UserSummary[]) => void;
}): React.JSX.Element {
  const t = useT();
  const { client } = useAuth();
  const [friends, setFriends] = useState<UserSummary[] | null>(null);
  const [q, setQ] = useState('');
  const recent = useMemo(() => recentFriends(), []);
  // Whoever the sheet was opened for comes first; ticking more does not reorder the list under the pointer.
  const [pinned] = useState(() => new Set(selected));

  // The list is asked for once; who is told about it may change without asking again.
  const tell = useEffectEvent((list: UserSummary[]) => onFriends?.(list));
  useEffect(() => {
    let alive = true;
    void client.get<{ friends: UserSummary[] }>(`/friends?limit=${FRIENDS_LIMIT}`).then((r) => {
      if (!alive) return;
      const list = r.ok ? (r.data.friends ?? []) : [];
      setFriends(list);
      tell(list);
    });
    return () => {
      alive = false;
    };
  }, [client]);

  const visible = useMemo(() => {
    const needle = q.trim().toLocaleLowerCase();
    const list = (friends ?? []).filter((f) => !exclude.includes(f.userId));
    const matching = needle
      ? list.filter((f) => `${f.displayName ?? ''} ${f.username}`.toLocaleLowerCase().includes(needle))
      : list;
    // The friend it was opened for, recent ones, who is online, then by name.
    const rank = (f: UserSummary): number => {
      if (pinned.has(f.userId)) return -1;
      const r = recent.indexOf(f.userId);
      return r >= 0 ? r : 100 + (f.online ? 0 : 100);
    };
    return [...matching].sort((a, b) => rank(a) - rank(b) || (a.displayName || a.username).localeCompare(b.displayName || b.username));
  }, [friends, q, exclude, recent, pinned]);

  function toggle(id: string): void {
    if (selected.includes(id)) onChange(selected.filter((s) => s !== id));
    else if (max === 1) onChange([id]);
    else if (selected.length < max) onChange([...selected, id]);
  }

  if (friends === null) return <p className="muted invite-friends-loading">{t('common.loading')}</p>;
  if (friends.length === 0) {
    return (
      <p className="invite-empty">
        {t('play.invite.none')}{' '}
        <Link to="/app/friends" className="link">
          {t('play.invite.findFriends')}
        </Link>
      </p>
    );
  }

  const recentCount = visible.filter((f) => recent.includes(f.userId)).length;
  return (
    <fieldset className={`invite-friends${tone ? ` ${ticketToneClass(tone)}` : ''}`}>
      <legend className="chip-radio-legend">{t('play.invite.friends')}</legend>
      <SearchField
        icon
        inputClassName="invite-search"
        value={q}
        onValueChange={setQ}
        placeholder={t('play.invite.search')}
        aria-label={t('play.invite.search')}
        autoComplete="off"
      />
      {visible.length === 0 ? (
        <p className="muted invite-empty">{t('play.invite.noMatch')}</p>
      ) : (
        <ul className="invite-list">
          {visible.map((f, i) => {
            const on = selected.includes(f.userId);
            const full = !on && max > 1 && selected.length >= max;
            return (
              <li key={f.userId}>
                {i === 0 && recentCount > 0 && !q && <span className="invite-group">{t('play.invite.recent')}</span>}
                {i === recentCount && recentCount > 0 && !q && <span className="invite-group">{t('play.invite.all')}</span>}
                <label className={`invite-friend${on ? ' is-on' : ''}${full ? ' is-full' : ''}`} data-friend={f.userId}>
                  <input type="checkbox" checked={on} disabled={full} onChange={() => toggle(f.userId)} />
                  <Avatar url={f.avatarUrl} online={f.online} glyphSize={18} />
                  <span className="invite-friend-text">
                    <span className="invite-friend-name">{f.displayName || f.username}</span>
                    <span className="invite-friend-handle">
                      @{f.username}
                      {f.online && <span className="sr-only"> · {t('play.invite.online')}</span>}
                    </span>
                  </span>
                  {on && (
                    <span className="invite-friend-ticket" aria-hidden="true">
                      <TicketIcon size={18} />
                    </span>
                  )}
                </label>
              </li>
            );
          })}
        </ul>
      )}
      {max > 1 && selected.length >= max && <p className="muted invite-max">{t('play.invite.max', { count: max })}</p>}
    </fieldset>
  );
}
