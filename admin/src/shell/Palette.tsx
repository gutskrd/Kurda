/**
 * Search everything from one box: pages by name or purpose, a user or case by id, people by name, and the console's
 * own actions. Before anything is typed it offers the pages opened last. ⌘K, Ctrl+K or / opens it on a computer, the
 * Search tab on a phone; arrows move, Enter opens, Escape closes.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { NAV_GROUPS, RECORD_ID, entryHref, href, searchNav, type NavEntry } from '../navigation';
import { go } from '../nav';
import { Icon, type IconName } from '../ui';
import { Layer, useModal } from '../ui/modal';
import { recentPages } from './recent';

/** Something the console can do from search: switch the theme, show the keys, sign out. */
export interface PaletteAction {
  id: string;
  label: string;
  icon: IconName;
  /** Other words it is found by. */
  keywords?: string;
  /** Its key on a computer, shown beside it so it is learned. */
  keys?: string;
  run: () => void;
}

interface Item {
  id: string;
  label: string;
  meta?: string;
  icon: IconName;
  keys?: string;
  run: () => void;
}

interface Group {
  title: string;
  items: Item[];
}

const MAX_PAGES = 8;

function groupLabel(entry: NavEntry): string {
  return NAV_GROUPS.find((g) => g.key === entry.group)?.label ?? '';
}

function pageItem(entry: NavEntry): Item {
  return { id: `page-${entry.id}`, label: entry.title ?? entry.label, meta: groupLabel(entry), icon: entry.icon, run: () => go(entryHref(entry)) };
}

/** The results for what is typed, grouped as they are shown. */
export function paletteResults(query: string, entries: readonly NavEntry[], actions: readonly PaletteAction[]): Group[] {
  const q = query.trim();
  const groups: Group[] = [];
  const opens = (id: string): boolean => entries.some((n) => n.id === id);
  if (!q) {
    const recent = recentPages()
      .map((id) => entries.find((n) => n.id === id))
      .filter((n): n is NavEntry => n !== undefined);
    if (recent.length) groups.push({ title: 'Recent', items: recent.map(pageItem) });
    groups.push({ title: 'Actions', items: actions.map((a) => ({ ...a, id: `action-${a.id}` })) });
    return groups;
  }

  const jump: Item[] = [];
  if (RECORD_ID.test(q)) {
    const id = q.toLowerCase();
    if (opens('users')) jump.push({ id: 'jump-user', label: 'Open the user with this id', meta: 'Users', icon: 'users', run: () => go(href('users', id)) });
    if (opens('moderation')) jump.push({ id: 'jump-case', label: 'Open the case with this id', meta: 'Moderation', icon: 'flag', run: () => go(href('moderation', id)) });
  } else if (opens('users') && q.replace(/^@/, '').length >= 2) {
    const name = q.replace(/^@/, '');
    jump.push({
      id: 'jump-people',
      label: `Find people matching “${name}”`,
      meta: 'Users',
      icon: 'search',
      run: () => go(`users?${new URLSearchParams({ q: name }).toString()}`),
    });
  }
  if (jump.length) groups.push({ title: 'Jump to', items: jump });

  const pages = searchNav(entries, q).slice(0, MAX_PAGES);
  if (pages.length) groups.push({ title: 'Pages', items: pages.map(pageItem) });

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const matched = actions.filter((a) => words.every((w) => `${a.label} ${a.keywords ?? ''}`.toLowerCase().includes(w)));
  if (matched.length) groups.push({ title: 'Actions', items: matched.map((a) => ({ ...a, id: `action-${a.id}` })) });
  return groups;
}

export function Palette({
  open,
  onClose,
  entries,
  actions,
}: {
  open: boolean;
  onClose: () => void;
  entries: readonly NavEntry[];
  actions: readonly PaletteAction[];
}): React.JSX.Element | null {
  const panel = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const id = useId();
  useModal(panel, open, onClose);

  const groups = useMemo(() => (open ? paletteResults(query, entries, actions) : []), [open, query, entries, actions]);
  const items = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const current = items[Math.min(active, items.length - 1)];

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);
  useEffect(() => setActive(0), [query]);
  useEffect(() => {
    if (!current) return;
    list.current?.querySelector(`[data-item="${current.id}"]`)?.scrollIntoView?.({ block: 'nearest' });
  }, [current]);

  if (!open) return null;

  const run = (item: Item): void => {
    onClose();
    item.run();
  };

  const onKey = (e: React.KeyboardEvent): void => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (items.length === 0) return;
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((a) => (Math.min(a, items.length - 1) + step + items.length) % items.length);
    } else if (e.key === 'Enter' && current) {
      e.preventDefault();
      run(current);
    }
  };

  const optionId = (item: Item): string => `${id}-${item.id}`;

  return (
    <Layer>
      <div className="layer-scrim palette-scrim" onClick={onClose} aria-hidden="true" />
      <div ref={panel} className="palette" role="dialog" aria-modal="true" aria-label="Search" tabIndex={-1}>
        <div className="palette-head">
          <Icon name="search" size={18} className="palette-glass" />
          <input
            data-autofocus
            type="search"
            className="palette-input"
            role="combobox"
            aria-label="Search pages, people and actions"
            aria-expanded={items.length > 0}
            aria-controls={`${id}-list`}
            aria-autocomplete="list"
            aria-activedescendant={current ? optionId(current) : undefined}
            placeholder="Search pages, people and actions"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="go"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKey}
          />
          <button type="button" className="ghost palette-cancel" onClick={onClose}>
            Cancel
          </button>
        </div>
        <div ref={list} id={`${id}-list`} className="palette-list" role="listbox" aria-label="Results">
          {items.length === 0 && (
            <p className="palette-empty" role="presentation">
              Nothing is called “{query.trim()}”. Try what the page is for, such as “reports” or “microphone”.
            </p>
          )}
          {groups.map((group, g) => (
            <div key={group.title} role="group" aria-labelledby={`${id}-g${g}`} className="palette-group">
              <div id={`${id}-g${g}`} className="palette-group-title" role="presentation">
                {group.title}
              </div>
              {group.items.map((item) => (
                <div
                  key={item.id}
                  id={optionId(item)}
                  data-item={item.id}
                  role="option"
                  aria-selected={item === current}
                  className={`palette-item${item === current ? ' is-active' : ''}`}
                  onMouseMove={() => setActive(items.indexOf(item))}
                  onClick={() => run(item)}
                >
                  <Icon name={item.icon} className="palette-item-icon" />
                  <span className="palette-item-label">{item.label}</span>
                  {item.meta && <span className="palette-item-meta">{item.meta}</span>}
                  {item.keys && <kbd className="palette-keys">{item.keys}</kbd>}
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="palette-foot" aria-hidden="true">
          <span>
            <kbd>↑</kbd> <kbd>↓</kbd> to move
          </span>
          <span>
            <kbd>↵</kbd> to open
          </span>
          <span>
            <kbd>esc</kbd> to close
          </span>
        </div>
      </div>
    </Layer>
  );
}
