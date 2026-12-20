/**
 * The console's pages in their groups, only those this login can open, each with its waiting count: the sidebar on a
 * computer, the More sheet on a phone.
 */
import { useId } from 'react';
import { NAV_GROUPS, entryHref, type NavEntry } from '../navigation';
import { Icon } from '../ui';
import type { NavCount, NavCounts } from './counts';

export function NavList({
  entries,
  active,
  counts,
  onPick,
}: {
  entries: readonly NavEntry[];
  active: NavEntry | undefined;
  counts: NavCounts;
  onPick?: () => void;
}): React.JSX.Element {
  const id = useId();
  return (
    <div className="nav-groups">
      {entries.length === 0 && <p className="nav-empty">No page is called that.</p>}
      {NAV_GROUPS.map((group) => {
        const items = entries.filter((n) => n.group === group.key);
        if (items.length === 0) return null;
        return (
          <div key={group.key} className="nav-group">
            <h2 className="nav-group-label" id={`${id}-${group.key}`}>
              {group.label}
            </h2>
            <ul aria-labelledby={`${id}-${group.key}`}>
              {items.map((n) => (
                <li key={n.id}>
                  <a className="navlink" href={entryHref(n)} aria-current={n.id === active?.id ? 'page' : undefined} onClick={() => onPick?.()}>
                    <Icon name={n.icon} />
                    <span className="navlink-label">{n.label}</span>
                    <CountBadge count={counts[n.id as keyof NavCounts]} />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

export function CountBadge({ count, className = 'nav-count' }: { count: NavCount | undefined; className?: string }): React.JSX.Element | null {
  if (!count || count.count <= 0) return null;
  const shown = count.count > 99 ? '99+' : String(count.count);
  return (
    <span className={`${className}${count.urgent ? ' is-urgent' : ''}`}>
      <span aria-hidden="true">{shown}</span>
      <span className="sr-only">
        , {count.count} {count.what}
        {count.urgent ? ', urgent' : ''}
      </span>
    </span>
  );
}
