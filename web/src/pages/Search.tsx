import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { compactCount } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { describeError } from '../lib/api';
import { useApiGet } from '../lib/useApi';
import { AddFriendButton } from '../social/FriendTickets';
import type { SuggestedFriend, UserSummary } from '../lib/types';
import type { SearchResult } from '../dictionary/types';
import { useDebouncedValue } from '../dictionary/useDebouncedValue';
import { EntryView } from '../dictionary/EntryView';
import { SourceLine } from '../dictionary/SourceLine';
import { Avatar } from '../components/Avatar';
import { EmptyState, ErrorState } from '../components/states';
import { ListRowsSkeleton } from '../components/skeletons';
import { ChevronIcon, CloseIcon, DictionaryIcon, SearchIcon, TrophyIcon, UsersIcon } from '../components/icons';
import { useProfileModal } from '../profile/ProfileModal';
import { useLocale, useT } from '../i18n/I18nProvider';
import { posLead } from '../dictionary/pos';
import { publishedDictionary } from '../layouts/navLinks';
import { addRecentSearch, clearRecentSearches, readRecentSearches } from '../search/recentSearches';
import { Highlighted } from '../search/Highlighted';
import { ParentalOffPlace, useClosedHere } from '../parental/ParentalNote';

/** What a search covers: people and words (GET /users/search, GET /dictionary/search); posts have no search yet. */
type Scope = 'people' | 'words';
const SCOPES: readonly Scope[] = ['people', 'words'];
const asScope = (v: string | null): Scope => (v === 'words' ? 'words' : 'people');

/** The server refuses people searches over thirty characters. */
const PEOPLE_MAX = 30;

/**
 * Search (/app/search): all results for people and words from one field. The bar's field (search/NavSearch.tsx) shows a
 * few as you type, and "See all results" lands here. The field stays pinned; the query, scope and open word live in the
 * address so a search can be shared, reloaded and gone back to. With nothing typed it shows this visit's searches,
 * people you may know, and ways into the dictionary and rankings. Visitors get the published dictionary for words and
 * an invitation for people, since both searches need an account.
 */
export function Search(): React.JSX.Element {
  const t = useT();
  const { status } = useAuth();
  const [params, setParams] = useSearchParams();
  const scope = asScope(params.get('type'));
  const [query, setQuery] = useState(params.get('q') ?? '');
  const [recents, setRecents] = useState<string[]>(readRecentSearches);
  // The open word comes from the address, so the bar's search can open one here and Back closes it.
  const entry = params.get('entry');
  const debounced = useDebouncedValue(query.trim(), 300);
  const field = useRef<HTMLInputElement>(null);
  const signedIn = status === 'signedIn';

  /*
   * The address and the field follow each other only when the other really moved: typing reaches the address once it
   * settles, without a history entry per letter, and a search started in the bar while this page is open arrives as a
   * new address that the field takes up.
   */
  const asked = params.get('q') ?? '';
  const settled = useRef(debounced);
  useEffect(() => {
    if (debounced === settled.current) return;
    settled.current = debounced;
    if (debounced === asked) return;
    const next = new URLSearchParams(params);
    if (debounced) next.set('q', debounced);
    else next.delete('q');
    setParams(next, { replace: true });
  }, [debounced, asked, params, setParams]);
  const seen = useRef(asked);
  useEffect(() => {
    if (asked === seen.current) return;
    seen.current = asked;
    if (asked !== debounced) setQuery(asked);
  }, [asked, debounced]);

  const setEntry = (id: string | null): void => {
    const p = new URLSearchParams(params);
    if (id) p.set('entry', id);
    else p.delete('entry');
    // Opening a word adds a step Back can undo; closing one returns to the list without adding one.
    setParams(p, { replace: !id });
  };

  const choose = (next: Scope): void => {
    const p = new URLSearchParams(params);
    if (next === 'people') p.delete('type');
    else p.set('type', next);
    p.delete('entry');
    setParams(p, { replace: true });
  };

  const remember = (term: string): void => setRecents(addRecentSearch(term));

  const clear = (): void => {
    setQuery('');
    field.current?.focus();
  };

  if (entry && signedIn) {
    return (
      <div className="container container-narrow search-page">
        <button type="button" className="btn btn-ghost btn-sm search-back" onClick={() => setEntry(null)}>
          <ChevronIcon size={16} className="back-chevron" />
          {t('dictionary.backToSearch')}
        </button>
        {/* Keyed so a related word starts from its own skeleton, never with the last word's headword or bookmark. */}
        <EntryView key={entry} entryId={entry} onOpenEntry={(id) => setEntry(id)} />
        <SourceLine />
      </div>
    );
  }

  return (
    <div className="container container-narrow search-page">
      <h1 className="page-title search-title">{t('nav.search')}</h1>

      <div className="search-bar">
        <form
          role="search"
          className="search-field"
          onSubmit={(e) => {
            e.preventDefault();
            if (query.trim()) remember(query);
          }}
        >
          <label htmlFor="search-q" className="sr-only">
            {t('search.label')}
          </label>
          <SearchIcon size={20} className="search-field-icon" />
          <input
            id="search-q"
            ref={field}
            className="input search-input"
            type="search"
            value={query}
            maxLength={scope === 'people' ? PEOPLE_MAX : 100}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={scope === 'people' ? t('friends.searchPlaceholder') : t('dictionary.searchPlaceholder')}
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="search"
            onKeyDown={(e) => {
              if (e.key !== 'Escape' || !query) return;
              e.preventDefault();
              clear();
            }}
          />
          {query && (
            <button
              type="button"
              className="search-clear"
              onMouseDown={(e) => e.preventDefault()}
              onClick={clear}
              aria-label={t('search.clear')}
            >
              <CloseIcon size={16} />
            </button>
          )}
        </form>
        <div className="search-scopes" role="group" aria-label={t('search.scopeLabel')}>
          {SCOPES.map((s) => (
            <button
              key={s}
              type="button"
              className={`chip${scope === s ? ' active' : ''}`}
              aria-pressed={scope === s}
              onClick={() => choose(s)}
            >
              {s === 'people' ? t('search.scope.people') : t('search.scope.words')}
            </button>
          ))}
        </div>
      </div>

      {!signedIn ? (
        <GuestSearch scope={scope} />
      ) : !debounced ? (
        <Explore
          recents={recents}
          onRecent={(term) => setQuery(term)}
          onClearRecents={() => {
            clearRecentSearches();
            setRecents([]);
          }}
        />
      ) : scope === 'people' ? (
        <PeopleResults query={debounced} onOpen={() => remember(debounced)} />
      ) : (
        <WordResults
          query={debounced}
          onOpen={(id) => {
            remember(debounced);
            setEntry(id);
          }}
        />
      )}
    </div>
  );
}

/** One person in a list: their face and name open their profile, where the actions are. */
function PersonRow({
  user,
  meta,
  action,
  onOpen,
  query = '',
}: {
  user: UserSummary;
  meta?: string;
  action?: React.ReactNode;
  onOpen?: () => void;
  /** What was searched, marked where it appears in the name. */
  query?: string;
}): React.JSX.Element {
  const t = useT();
  const { openProfile } = useProfileModal();
  return (
    <li className="list-row">
      <button
        type="button"
        className="list-row-main"
        onClick={() => {
          onOpen?.();
          openProfile({ kind: 'user', userId: user.userId, username: user.username });
        }}
      >
        <Avatar url={user.avatarUrl} online={user.online} />
        <span className="list-row-text">
          <span className="list-row-title" dir="auto">
            <Highlighted text={user.displayName || user.username} query={query} />
          </span>
          <span className="list-row-sub" dir="auto">
            {meta ?? (
              <>
                <span dir="ltr">
                  @<Highlighted text={user.username} query={query} />
                </span>
                {user.friend && ` · ${t('search.friend')}`}
              </>
            )}
          </span>
        </span>
      </button>
      {action}
    </li>
  );
}

/**
 * People matching the query. The last answer stays, marked for the query it answered, while the next loads; only the
 * first search shows a skeleton.
 */
function PeopleResults({ query, onOpen }: { query: string; onOpen: () => void }): React.JSX.Element {
  // Where the law keeps finding people from a teen's age, the search is not asked, only explained.
  return useClosedHere('friends') ? <ParentalOffPlace control="friends" /> : <PeopleFound query={query} onOpen={onOpen} />;
}

function PeopleFound({ query, onOpen }: { query: string; onOpen: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const t = useT();
  const [shown, setShown] = useState<{ query: string; results: UserSummary[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let live = true;
    setError(null);
    void client.get<{ results: UserSummary[] }>(`/users/search?q=${encodeURIComponent(query.slice(0, PEOPLE_MAX))}`).then((res) => {
      if (!live) return;
      if (res.ok) setShown({ query, results: res.data.results ?? [] });
      else setError(describeError(res.error, t));
    });
    return () => {
      live = false;
    };
  }, [client, query, t, nonce]);

  if (error) return <ErrorState message={error} onRetry={() => setNonce((n) => n + 1)} />;
  if (!shown) return <ListRowsSkeleton avatar />;
  if (shown.results.length === 0)
    return <EmptyState title={t('friends.noResults')} message={t('search.noPeopleBody')} />;
  return (
    <section aria-label={t('search.scope.people')} aria-busy={shown.query !== query}>
      <ul className="list">
        {shown.results.map((u) => (
          <PersonRow key={u.userId} user={u} onOpen={onOpen} query={shown.query} />
        ))}
      </ul>
    </section>
  );
}

function WordResults({ query, onOpen }: { query: string; onOpen: (entryId: string) => void }): React.JSX.Element {
  const { client } = useAuth();
  const t = useT();
  // The answer shown and its query, kept while the next loads, as in PeopleResults.
  const [shown, setShown] = useState<{ query: string; result: SearchResult } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let live = true;
    setError(null);
    void client.get<SearchResult>(`/dictionary/search?q=${encodeURIComponent(query)}&limit=20`).then((res) => {
      if (!live) return;
      if (res.ok) setShown({ query, result: res.data });
      else setError(describeError(res.error, t));
    });
    return () => {
      live = false;
    };
  }, [client, query, t, nonce]);

  if (error) return <ErrorState message={error} onRetry={() => setNonce((n) => n + 1)} />;
  if (!shown) return <ListRowsSkeleton />;
  const { result } = shown;
  const hits = result.results ?? [];
  if (hits.length === 0) return <EmptyState title={t('dictionary.noResults', { query: shown.query })} message={t('search.noWordsBody')} />;
  return (
    <section aria-label={t('search.scope.words')} aria-busy={shown.query !== query}>
      {result.fuzzy && hits.length > 0 && <p className="muted search-note">{t('dictionary.noExactMatch')}</p>}
      <ul className="list">
        {hits.map((hit) => (
          <li key={hit.entryId} className="list-row">
            <button type="button" className="list-row-main" onClick={() => onOpen(hit.entryId)}>
              <span className="list-row-text">
                <span className="list-row-title" lang="ku">
                  <Highlighted text={hit.headword} query={shown.query} />
                </span>
                <span className="list-row-sub">
                  {posLead(t, hit.pos)}
                  {hit.definitionEn ?? hit.definitionKu ?? ''}
                </span>
              </span>
              <ChevronIcon size={16} className="list-row-go flip-rtl" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The page before anything is typed: recent searches, people you might know, and the two most-sought places. */
function Explore({
  recents,
  onRecent,
  onClearRecents,
}: {
  recents: string[];
  onRecent: (term: string) => void;
  onClearRecents: () => void;
}): React.JSX.Element {
  const t = useT();
  return (
    <>
      {recents.length > 0 && (
        <section className="search-section" aria-labelledby="search-recent">
          <div className="search-section-head">
            <h2 className="learn-section-title" id="search-recent">
              {t('rail.recent')}
            </h2>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClearRecents}>
              {t('search.clearRecent')}
            </button>
          </div>
          <div className="search-recents">
            {recents.map((r) => (
              <button key={r} type="button" className="chip" onClick={() => onRecent(r)}>
                {r}
              </button>
            ))}
          </div>
        </section>
      )}
      <Suggestions />
      <ExploreLinks signedIn />
    </>
  );
}

/** People you may know, each with Add, which hands them a ticket and leaves "Requested" to take back (social/FriendTickets.tsx). */
function Suggestions(): React.JSX.Element | null {
  const t = useT();
  const locale = useLocale();
  const suggestions = useApiGet<{ suggestions: SuggestedFriend[] }>('/friends/suggestions');
  // A request that did not go (a full list, too many out) says why (lib/limits.ts).
  const [err, setErr] = useState<string | null>(null);
  const list = suggestions.data?.suggestions ?? [];
  if (suggestions.loading || list.length === 0) return null;

  return (
    <section className="search-section" aria-labelledby="search-suggested">
      <div className="search-section-head">
        <h2 className="learn-section-title" id="search-suggested">
          {t('friends.suggestions')}
        </h2>
        <Link to="/app/friends" className="btn btn-ghost btn-sm">
          {t('friends.yours')}
        </Link>
      </div>
      {err && (
        <div className="msg msg-error" role="alert">
          {err}
        </div>
      )}
      <ul className="list">
        {list.slice(0, 6).map((u) => (
          <PersonRow
            key={u.userId}
            user={u}
            meta={t('friends.mutual', { count: compactCount(u.mutualCount, locale) })}
            action={
              // A secondary pill, so a column of buttons does not outshout the page.
              <AddFriendButton
                userId={u.userId}
                name={u.displayName || u.username}
                status="none"
                label={t('friends.add')}
                variant="secondary"
                onError={setErr}
              />
            }
          />
        ))}
      </ul>
    </section>
  );
}

function ExploreLinks({ signedIn }: { signedIn: boolean }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const dictionary = (
    <>
      <DictionaryIcon size={22} />
      <span className="list-row-text">
        <span className="list-row-title">{t('nav.dictionary')}</span>
        <span className="list-row-sub">{t('learn.tools.dictionary')}</span>
      </span>
      <ChevronIcon size={16} className="list-row-go flip-rtl" />
    </>
  );
  return (
    <section className="search-section" aria-labelledby="search-explore">
      <h2 className="learn-section-title" id="search-explore">
        {t('search.explore')}
      </h2>
      <ul className="list">
        <li className="list-row">
          {signedIn ? (
            <Link to="/app/dictionary" className="list-row-main">
              {dictionary}
            </Link>
          ) : (
            <a href={publishedDictionary(locale)} className="list-row-main">
              {dictionary}
            </a>
          )}
        </li>
        <li className="list-row">
          <Link to="/app/rankings" className="list-row-main">
            <TrophyIcon size={22} />
            <span className="list-row-text">
              <span className="list-row-title">{t('nav.rankings')}</span>
              <span className="list-row-sub">{t('learn.rankingsSub')}</span>
            </span>
            <ChevronIcon size={16} className="list-row-go flip-rtl" />
          </Link>
        </li>
      </ul>
    </section>
  );
}

/** Search for a visitor: words go to the published dictionary; finding people explains what an account is for. */
function GuestSearch({ scope }: { scope: Scope }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  if (scope === 'words') {
    return (
      <>
        <div className="search-guest">
          <DictionaryIcon size={28} />
          <p className="search-guest-title">{t('search.guestWords')}</p>
          <a href={publishedDictionary(locale)} className="btn btn-primary">
            {t('search.openDictionary')}
          </a>
        </div>
        <ExploreLinks signedIn={false} />
      </>
    );
  }
  return (
    <>
      <div className="search-guest">
        <UsersIcon size={28} />
        <p className="search-guest-title">{t('gate.title')}</p>
        <p className="muted">{t('gate.body', { what: t('gate.what.addFriends') })}</p>
        <div className="gate-actions">
          <Link to="/register" className="btn btn-primary" state={{ from: '/app/search' }}>
            {t('auth.login.createAccount')}
          </Link>
          <Link to="/login" className="btn btn-secondary" state={{ from: '/app/search' }}>
            {t('nav.login')}
          </Link>
        </div>
      </div>
      <ExploreLinks signedIn={false} />
    </>
  );
}
