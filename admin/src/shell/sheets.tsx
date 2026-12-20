/**
 * The frame's own sheets: More (every page, with a box to find one), the account (who is signed in, light or dark,
 * sign out) and the keyboard shortcuts.
 */
import { useId, useState, type ReactNode } from 'react';
import { useAuth } from '../auth';
import { GO_KEYS, NAV, ROLE_NAME, entryHref, href, searchNav, type NavEntry } from '../navigation';
import { useSession } from '../session';
import { setThemeChoice, useThemeChoice, type ThemeChoice } from '../theme';
import { Dialog, Drawer, Icon } from '../ui';
import type { NavCounts } from './counts';
import { NavList } from './NavList';

export function MoreSheet({
  open,
  onClose,
  entries,
  active,
  counts,
}: {
  open: boolean;
  onClose: () => void;
  entries: readonly NavEntry[];
  active: NavEntry | undefined;
  counts: NavCounts;
}): React.JSX.Element {
  const [query, setQuery] = useState('');
  const id = useId();
  const shown = searchNav(entries, query);
  const close = (): void => {
    setQuery('');
    onClose();
  };
  return (
    <Drawer id="more-sheet" open={open} onClose={close} side="bottom" title="All pages" className="more-sheet">
      <nav className="nav" aria-label="Admin pages">
        <div className="nav-search" role="search">
          <Icon name="search" size={16} />
          <label htmlFor={`${id}-q`} className="sr-only">
            Find a page
          </label>
          <input
            id={`${id}-q`}
            type="search"
            value={query}
            placeholder="Find a page"
            autoComplete="off"
            enterKeyHint="go"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && shown[0]) {
                e.preventDefault();
                location.hash = entryHref(shown[0]).slice(1);
                close();
              } else if (e.key === 'Escape' && query) {
                e.stopPropagation();
                setQuery('');
              }
            }}
          />
        </div>
        <NavList entries={shown} active={active} counts={counts} onPick={close} />
      </nav>
    </Drawer>
  );
}

const THEMES: { value: ThemeChoice; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

/** Whether the console runs as an app from the home screen rather than in a browser tab. */
function installed(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || !!window.matchMedia?.('(display-mode: standalone)').matches;
}

export function AccountSheet({
  open,
  onClose,
  onSignOut,
  onShortcuts,
}: {
  open: boolean;
  onClose: () => void;
  onSignOut: () => void;
  onShortcuts: () => void;
}): React.JSX.Element {
  const { me, logout } = useAuth();
  const session = useSession();
  const theme = useThemeChoice();
  const id = useId();
  const roles = (session.staffRoles.length ? session.staffRoles : session.roles).map((r) => ROLE_NAME[r] ?? r);
  const name = me ? `@${me.username}` : 'Signed in';
  const touch = !!window.matchMedia?.('(pointer: coarse)').matches;
  return (
    <Drawer id="account-sheet" open={open} onClose={onClose} side="bottom" title="Account" className="account-sheet">
      <div className="account-card">
        <Avatar name={me?.username} size={44} />
        <div className="account-who">
          <div className="account-name">{name}</div>
          <div className="account-role">{roles.join(' · ') || 'Staff'}</div>
        </div>
      </div>

      <fieldset className="segmented" aria-describedby={`${id}-theme-hint`}>
        <legend className="sheet-label">Appearance</legend>
        <div className="segmented-row">
          {THEMES.map((t) => (
            <label key={t.value} className={`segment${theme === t.value ? ' is-on' : ''}`}>
              <input type="radio" name={`${id}-theme`} value={t.value} checked={theme === t.value} onChange={() => setThemeChoice(t.value)} />
              {t.label}
            </label>
          ))}
        </div>
        <p id={`${id}-theme-hint`} className="sheet-hint">
          System follows this device’s own light or dark setting.
        </p>
      </fieldset>

      <ul className="sheet-rows">
        <li>
          <a className="sheet-row" href={href('security')} onClick={onClose}>
            <Icon name="lock" />
            <span>My security</span>
            <Icon name="chevronRight" className="sheet-row-go" />
          </a>
        </li>
        {!touch && (
          <li>
            <button
              type="button"
              className="sheet-row"
              onClick={() => {
                onClose();
                onShortcuts();
              }}
            >
              <Icon name="keyboard" />
              <span>Keyboard shortcuts</span>
              <kbd className="sheet-row-go">?</kbd>
            </button>
          </li>
        )}
      </ul>

      {touch && !installed() && (
        <p className="sheet-hint install-hint">
          To open the console like an app, full screen with its own icon: choose Add to Home Screen in your browser’s Share or ⋮ menu.
        </p>
      )}

      <button
        type="button"
        className="danger sign-out"
        onClick={() => {
          onClose();
          logout();
          onSignOut();
        }}
      >
        <Icon name="logout" />
        Sign out
      </button>
    </Drawer>
  );
}

/** A person's initial in a circle: who is signed in, at a glance, in the top bar and the sidebar. */
export function Avatar({ name, size = 32 }: { name: string | undefined; size?: number }): React.JSX.Element {
  const initial = (name ?? '').replace(/^@/, '').charAt(0).toUpperCase() || '·';
  return (
    <span className="avatar" style={{ width: size, height: size }} aria-hidden="true">
      {initial}
    </span>
  );
}

const PAGE_LABEL = Object.fromEntries(NAV.map((n) => [n.id, n.title ?? n.label]));

export function ShortcutSheet({ open, onClose, canOpen }: { open: boolean; onClose: () => void; canOpen: (id: string) => boolean }): React.JSX.Element {
  const rows: { keys: ReactNode; what: string }[] = [
    {
      keys: (
        <>
          <kbd>⌘</kbd> <kbd>K</kbd>, <kbd>Ctrl</kbd> <kbd>K</kbd> or <kbd>/</kbd>
        </>
      ),
      what: 'Search pages, people and actions',
    },
    { keys: <kbd>?</kbd>, what: 'These shortcuts' },
    ...GO_KEYS.filter((k) => canOpen(k.id)).map((k) => ({
      keys: (
        <>
          <kbd>g</kbd> then <kbd>{k.key}</kbd>
        </>
      ),
      what: `Go to ${PAGE_LABEL[k.id]}`,
    })),
    {
      keys: (
        <>
          <kbd>j</kbd> <kbd>k</kbd>
        </>
      ),
      what: 'Next and previous in the queue, a case and picture checks',
    },
    { keys: <kbd>Esc</kbd>, what: 'Close what is open' },
  ];
  return (
    <Dialog open={open} onClose={onClose} title="Keyboard shortcuts" size="medium">
      <dl className="keys">
        {rows.map((row) => (
          <div key={row.what} className="keys-row">
            <dt>{row.keys}</dt>
            <dd>{row.what}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}
