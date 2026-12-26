/**
 * The console's pages in their groups, only those this login can open, each with its waiting count: the sidebar on a
 * computer, the More sheet on a phone.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { NAV_GROUPS, entryHref, type NavEntry, type NavGroupKey } from '../navigation';
import { Icon } from '../ui';
import type { NavCount, NavCounts } from './counts';

const OPEN_KEY = 'hevalo_admin_nav';
/** A login with this many pages or fewer sees them all; with more, the groups used every day stand open and the rest are folded. */
const ALL_OPEN = 16;
const DAILY: readonly NavGroupKey[] = ['overview', 'people', 'moderation'];

function readOpen(): Partial<Record<NavGroupKey, boolean>> {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(OPEN_KEY) ?? '{}');
    return kept !== null && typeof kept === 'object' ? (kept as Partial<Record<NavGroupKey, boolean>>) : {};
  } catch {
    return {};
  }
}

export function NavList({
  entries,
  active,
  counts,
  onPick,
  folds = false,
}: {
  entries: readonly NavEntry[];
  active: NavEntry | undefined;
  counts: NavCounts;
  onPick?: () => void;
  /** Each group folds under its name, and stays as it was left. The page one is on shows in a folded group too. */
  folds?: boolean;
}): React.JSX.Element {
  const id = useId();
  const [kept, setKept] = useState(readOpen);
  const list = useRef<HTMLDivElement>(null);
  // A page far down the list, opened from search or a link, is brought into sight.
  useEffect(() => {
    if (folds) list.current?.querySelector('[aria-current="page"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [folds, active?.id]);
  const isOpen = (key: NavGroupKey): boolean => !folds || (kept[key] ?? (entries.length <= ALL_OPEN || DAILY.includes(key) || active?.group === key));
  const fold = (key: NavGroupKey): void => {
    const next = { ...kept, [key]: !isOpen(key) };
    setKept(next);
    try {
      localStorage.setItem(OPEN_KEY, JSON.stringify(next));
    } catch {
      // Kept for this visit only.
    }
  };
  return (
    <div ref={list} className="nav-groups">
      {entries.length === 0 && <p className="nav-empty">No page is called that.</p>}
      {NAV_GROUPS.map((group) => {
        const items = entries.filter((n) => n.group === group.key);
        if (items.length === 0) return null;
        const open = isOpen(group.key);
        const shown = open ? items : items.filter((n) => n.id === active?.id);
        return (
          <div key={group.key} className="nav-group">
            <h2 className="nav-group-label">
              {folds ? (
                <button type="button" className="nav-group-fold" aria-expanded={open} onClick={() => fold(group.key)}>
                  <span id={`${id}-${group.key}`}>{group.label}</span>
                  {!open && <CountBadge count={waitingIn(items.filter((n) => n.id !== active?.id), counts)} />}
                  <Icon name="chevronDown" size={16} />
                </button>
              ) : (
                <span id={`${id}-${group.key}`}>{group.label}</span>
              )}
            </h2>
            <ul aria-labelledby={`${id}-${group.key}`}>
              {shown.map((n) => (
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

/** What waits behind a folded group, as one count. */
function waitingIn(items: readonly NavEntry[], counts: NavCounts): NavCount | undefined {
  const waiting = items.flatMap((n) => counts[n.id as keyof NavCounts] ?? []).filter((c) => c.count > 0);
  if (waiting.length === 0) return undefined;
  return { count: waiting.reduce((n, c) => n + c.count, 0), what: 'waiting', urgent: waiting.some((c) => c.urgent) };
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
