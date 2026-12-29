import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '../auth';
import { GO_KEYS, ROLE_NAME, TAB_LABEL, activeEntry, entryHref, holds, isDetailRoute, phoneTabs, visibleNav, type NavEntry, type Route } from '../navigation';
import { go } from '../nav';
import { useSession } from '../session';
import { setThemeChoice, useConsoleTheme } from '../theme';
import { Avatar, Icon, shortcutBlocked } from '../ui';
import { HevaloMark } from '../brand/HevaloMark';
import { HevaloName } from '../brand/HevaloName';
import { useNavCounts, type NavCount, type NavCounts } from '../shell/counts';
import { CountBadge, NavList } from '../shell/NavList';
import { Palette, type PaletteAction } from '../shell/Palette';
import { rememberPage } from '../shell/recent';
import { AccountSheet, MoreSheet, ShortcutSheet } from '../shell/sheets';
import { StepUp } from '../shell/StepUp';

/**
 * The console's frame. On a phone or tablet: a top bar with the page's name and Back on a record, and a tab bar with
 * Home, this person's two main pages, Search and More. On a computer: a sidebar with every page this login can open.
 * Search (⌘K, Ctrl+K or /) reaches every page, person and action from either.
 */
type Layer = 'none' | 'search' | 'more' | 'account' | 'keys';

/** How long after g the next key still counts as a go-to (g then q: the queue). */
const CHORD_MS = 1200;

const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

export function Shell({ route, children, onSignOut }: { route: Route; children: ReactNode; onSignOut: () => void }): React.JSX.Element {
  useConsoleTheme();
  const session = useSession();
  const { me, logout } = useAuth();
  const entries = useMemo(() => visibleNav(session), [session]);
  const active = activeEntry(route);
  const title = active ? (active.title ?? active.label) : 'Hevalo Admin';
  const detail = isDetailRoute(route);
  const tabs = useMemo(() => phoneTabs(entries), [entries]);
  const [layer, setLayer] = useState<Layer>('none');
  const close = useCallback(() => setLayer('none'), []);
  const counts = useNavCounts(holds(session, 'moderation.act'));
  const routeKey = `${route.page}/${route.rest.join('/')}`;
  const trail = useTrail(routeKey);
  const titleInBar = useTitleInBar(routeKey);
  useTyping();

  // A new page: any layer closes, the tab says where you are, search remembers it, and a screen reader starts at the
  // new page's heading rather than where the click was.
  const first = useRef(true);
  useEffect(() => {
    setLayer('none');
    document.title = active ? `${title} · Hevalo Admin` : 'Hevalo Admin';
    if (active) rememberPage(active.id);
    if (first.current) {
      first.current = false;
      return;
    }
    const frame = requestAnimationFrame(() => {
      const target = document.getElementById('page-title') ?? document.getElementById('main');
      target?.focus({ preventScroll: true });
      window.scrollTo({ top: 0 });
    });
    return () => cancelAnimationFrame(frame);
  }, [routeKey, active, title]);

  // The tab bar's room at the foot of the screen, and Back in place of a page's own back link, for the page's styles.
  useEffect(() => {
    const root = document.documentElement.classList;
    root.toggle('has-tabbar', !detail);
    root.toggle('is-detail', detail);
    return () => root.remove('has-tabbar', 'is-detail');
  }, [detail]);

  const signOut = useCallback(() => {
    logout();
    onSignOut();
  }, [logout, onSignOut]);

  const actions = useMemo<PaletteAction[]>(
    () => [
      { id: 'light', label: 'Switch to light', icon: 'sun', keywords: 'theme appearance look day', run: () => setThemeChoice('light') },
      { id: 'dark', label: 'Switch to dark', icon: 'moon', keywords: 'theme appearance look night', run: () => setThemeChoice('dark') },
      { id: 'system', label: 'Match this device’s light or dark', icon: 'monitor', keywords: 'theme appearance look system auto', run: () => setThemeChoice('system') },
      { id: 'keys', label: 'Keyboard shortcuts', icon: 'keyboard', keys: '?', keywords: 'keys help', run: () => setLayer('keys') },
      { id: 'sign-out', label: 'Sign out', icon: 'logout', keywords: 'log out leave', run: signOut },
    ],
    [signOut],
  );

  useShortcuts(entries, layer, setLayer);

  const back = (): void => {
    if (trail.current.length > 1) {
      history.back();
      return;
    }
    // Opened straight from a link: the page's own way back (a list with its filters), else its nav page.
    const own = document.querySelector<HTMLAnchorElement>('#main .page-back');
    if (own) location.href = own.href;
    else if (active) go(entryHref(active));
  };

  const name = me ? `@${me.username}` : 'Signed in';
  const roles = (session.staffRoles.length ? session.staffRoles : session.roles).map((r) => ROLE_NAME[r] ?? r).join(' · ') || 'Staff';
  const tabIds = new Set(tabs.map((t) => t.id));
  const moreCurrent = !!active && !tabIds.has(active.id);
  const moreCount = elsewhere(counts, tabIds);

  return (
    <div className="app">
      <a
        className="skip-link"
        href="#main"
        onClick={(e) => {
          // The address is the router's: move focus without touching it.
          e.preventDefault();
          document.getElementById('main')?.focus();
        }}
      >
        Skip to content
      </a>

      <aside className="sidebar">
        <Brand />
        <button type="button" className="sidebar-search" aria-haspopup="dialog" onClick={() => setLayer('search')}>
          <Icon name="search" size={18} />
          <span>Search</span>
          <kbd>{MAC ? '⌘K' : 'Ctrl K'}</kbd>
        </button>
        <nav className="nav" aria-label="Admin pages">
          <NavList entries={entries} active={active} counts={counts} folds />
        </nav>
        <button type="button" className="sidebar-account" aria-haspopup="dialog" onClick={() => setLayer('account')}>
          <Avatar name={me?.username} size={30} />
          <span className="account-who">
            <span className="account-name">{name}</span>
            <span className="account-role">{roles}</span>
          </span>
          <Icon name="more" />
        </button>
      </aside>

      <header className="topbar">
        <div className="topbar-lead">
          {detail ? (
            <button type="button" className="topbar-back" onClick={back}>
              <Icon name="chevronLeft" size={22} />
              Back
            </button>
          ) : (
            <HevaloMark size={28} className="brand-mark" />
          )}
        </div>
        <span className={`topbar-title${titleInBar ? '' : ' is-quiet'}`}>{title}</span>
        <div className="topbar-tools">
          {detail && (
            <button type="button" className="icon-button ghost" aria-label="Search" aria-haspopup="dialog" onClick={() => setLayer('search')}>
              <Icon name="search" size={22} />
            </button>
          )}
          <button
            type="button"
            className="avatar-button"
            aria-label="Account"
            aria-haspopup="dialog"
            aria-expanded={layer === 'account'}
            aria-controls={layer === 'account' ? 'account-sheet' : undefined}
            onClick={() => setLayer('account')}
          >
            <Avatar name={me?.username} size={32} />
          </button>
        </div>
      </header>

      <main id="main" className="main" tabIndex={-1}>
        {children}
      </main>

      <StepUp />

      {!detail && (
        <nav className="tabbar" aria-label="Main">
          {tabs.map((tab) => (
            <a key={tab.id} className="tabbar-item" href={entryHref(tab)} aria-current={tab.id === active?.id ? 'page' : undefined}>
              <span className="tabbar-label">{TAB_LABEL[tab.id] ?? tab.label}</span>
              <TabIcon icon={tab.icon} current={tab.id === active?.id} count={counts[tab.id as keyof NavCounts]} />
            </a>
          ))}
          <button type="button" className="tabbar-item" aria-haspopup="dialog" onClick={() => setLayer('search')}>
            <span className="tabbar-label">Search</span>
            <TabIcon icon="search" />
          </button>
          <button
            type="button"
            className={`tabbar-item${moreCurrent ? ' is-current' : ''}`}
            aria-haspopup="dialog"
            aria-expanded={layer === 'more'}
            aria-controls={layer === 'more' ? 'more-sheet' : undefined}
            onClick={() => setLayer('more')}
          >
            <span className="tabbar-label">More</span>
            <TabIcon icon="menu" count={moreCount} />
          </button>
        </nav>
      )}

      <Palette open={layer === 'search'} onClose={close} entries={entries} actions={actions} />
      <MoreSheet open={layer === 'more'} onClose={close} entries={entries} active={active} counts={counts} />
      <AccountSheet open={layer === 'account'} onClose={close} onSignOut={onSignOut} onShortcuts={() => setLayer('keys')} />
      <ShortcutSheet open={layer === 'keys'} onClose={close} canOpen={(id) => entries.some((n) => n.id === id)} />
    </div>
  );
}

function Brand(): React.JSX.Element {
  return (
    <span className="brand">
      <HevaloMark size={30} className="brand-mark" />
      <span>
        <span className="brand-name">
          <HevaloName size={13} /> Admin
        </span>
        <span className="brand-sub">Kurdish for everyone</span>
      </span>
    </span>
  );
}

function TabIcon({ icon, current = false, count }: { icon: NavEntry['icon']; current?: boolean; count?: NavCount }): React.JSX.Element {
  return (
    <span className="tabbar-icon">
      <Icon name={icon} size={24} filled={current} />
      <CountBadge count={count} className="tabbar-count" />
    </span>
  );
}

/** What waits on pages behind More, so a held picture is seen even when its page is not a tab. */
function elsewhere(counts: NavCounts, tabIds: ReadonlySet<string>): NavCount | undefined {
  const rest = Object.entries(counts).filter(([id, c]) => !tabIds.has(id) && c.count > 0);
  if (rest.length === 0) return undefined;
  return { count: rest.reduce((sum, [, c]) => sum + c.count, 0), urgent: rest.some(([, c]) => c.urgent), what: 'waiting on other pages' };
}

/**
 * The pages opened in this visit, as a stack: a page opened again from the one after it was a step back. Back in the
 * top bar steps back through it while there is somewhere in the console to go.
 */
function useTrail(routeKey: string): React.RefObject<string[]> {
  const trail = useRef<string[]>([]);
  useEffect(() => {
    const t = trail.current;
    if (t[t.length - 2] === routeKey) t.pop();
    else if (t[t.length - 1] !== routeKey) t.push(routeKey);
  }, [routeKey]);
  return trail;
}

/** Whether the top bar should name the page: once the page's own heading has scrolled under it, or when there is none. */
function useTitleInBar(routeKey: string): boolean {
  const [inBar, setInBar] = useState(false);
  useEffect(() => {
    let frame = 0;
    const check = (): void => {
      frame = 0;
      const heading = document.getElementById('page-title');
      const bar = document.querySelector('.topbar');
      if (!heading || !bar) {
        setInBar(true);
        return;
      }
      setInBar(heading.getBoundingClientRect().bottom <= bar.getBoundingClientRect().bottom);
    };
    const later = (): void => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    check();
    window.addEventListener('scroll', later, { passive: true });
    // A page names itself once its data is in: look again when what is on screen changes.
    const main = document.getElementById('main');
    const watch = typeof MutationObserver === 'function' && main ? new MutationObserver(later) : null;
    if (watch && main) watch.observe(main, { childList: true, subtree: true });
    return () => {
      window.removeEventListener('scroll', later);
      watch?.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [routeKey]);
  return inBar;
}

const TEXT_ENTRY = 'textarea, select, [contenteditable="true"], input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"], [type="range"], [type="file"], [type="color"])';

/** Marks the page while a finger types in a field, so the tab bar steps away from the keyboard. */
function useTyping(): void {
  useEffect(() => {
    const root = document.documentElement.classList;
    const touch = (): boolean => !!window.matchMedia?.('(pointer: coarse)').matches;
    const onIn = (e: FocusEvent): void => {
      if (touch() && e.target instanceof Element && e.target.matches(TEXT_ENTRY)) root.add('is-typing');
    };
    const onOut = (e: FocusEvent): void => {
      if (!(e.relatedTarget instanceof Element && e.relatedTarget.matches(TEXT_ENTRY))) root.remove('is-typing');
    };
    document.addEventListener('focusin', onIn);
    document.addEventListener('focusout', onOut);
    return () => {
      document.removeEventListener('focusin', onIn);
      document.removeEventListener('focusout', onOut);
      root.remove('is-typing');
    };
  }, []);
}

/**
 * The console's keys: ⌘K or Ctrl+K opens search from anywhere; / opens it and ? lists the keys where no field or
 * layer has the key; g then a letter opens a page. They listen first, so the letter after g never reaches a page's own
 * keys (a in picture checks approves).
 */
function useShortcuts(entries: readonly NavEntry[], layer: Layer, setLayer: (l: Layer) => void): void {
  const chord = useRef(0);
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        if (layer !== 'search' && document.body.classList.contains('has-layer')) return;
        e.preventDefault();
        setLayer(layer === 'search' ? 'none' : 'search');
        return;
      }
      if (shortcutBlocked(e)) {
        chord.current = 0;
        return;
      }
      if (chord.current && e.timeStamp - chord.current < CHORD_MS) {
        chord.current = 0;
        const target = GO_KEYS.find((k) => k.key === e.key.toLowerCase());
        const entry = target && entries.find((n) => n.id === target.id);
        if (!entry) return;
        e.preventDefault();
        e.stopPropagation();
        go(entryHref(entry));
        return;
      }
      if (e.key === 'g' && !e.shiftKey) {
        chord.current = e.timeStamp;
        e.stopPropagation();
      } else if (e.key === '/') {
        e.preventDefault();
        setLayer('search');
      } else if (e.key === '?') {
        e.preventDefault();
        setLayer('keys');
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [entries, layer, setLayer]);
}
