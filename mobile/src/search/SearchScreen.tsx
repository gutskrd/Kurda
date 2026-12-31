import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HELPLINE_URL, findsPosts, matchedParts, needsCare, type FriendStatus } from '@kurda/shared';
import { useNavigation } from '@react-navigation/native';
import { Linking, StyleSheet, View } from 'react-native';
import { ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { useAuth } from '../auth/AuthContext';
import { useAccountGate } from '../auth/AccountGate';
import type { RootNavigation } from '../navigation/rootStack';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { MIN_TOUCH_TARGET, REACH_OPEN, reachSlop } from '../a11y/a11y';
import { useLargeText } from '../a11y/useFontScale';
import { sectionLabel } from '../theme/fonts';
import { ClayButton, ErrorRetry, GlassCard, GradientBackground } from '../theme/glass';
import { Chips } from '../theme/Chips';
import { SearchField } from '../theme/SearchField';
import { Icon, type IconName } from '../theme/Icon';
import { Skeleton, SkeletonText } from '../theme/Skeleton';
import { useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useScreenBottomInset } from '../navigation/tabBarLayout';
import { BackButton } from '../navigation/BackButton';
import { useDirection } from '../reports/direction';
import { Avatar } from '../profile/Avatar';
import { deviceStore } from '../keyboard/deviceStore';
import { SEARCH_RECENTS_KEY, pushRecent, recentsFor, storedRecents } from '../dictionary/recents';
import { FollowButton } from '../social/FollowButton';
import { mutualText, shownName } from '../social/format';
import { useFollow } from '../social/useFollow';
import type { SearchHit, SearchResult } from '../dictionary/types';
import type { CourseMap, CourseSummary } from '../coursemap/types';
import { flattenMap } from '../coursemap/node';
import { SCOPES, SCOPE_LABEL, filterByLabel, gameDestinations, matches, peopleQuery, readyForServer, scopesToRun, tagNamed, wayWord, type Scope } from './scope';
import { GAME_CARDS, learnGameCard, type GameCard } from '../games/gameCards';
import { PHONE_LEARN_GAMES, useListedLearnGames } from '../games/learnGames';
import { EmptyState } from '../theme/EmptyState';
import { describeError } from '../api/errors';
import type { ApiError } from '../api/types';
import { DiscoverGrid } from './DiscoverGrid';
import { FoundCards, FoundGrid } from './FoundPosts';
import { MissingNote, NobodyFound } from './NobodyFound';
import { useHomePages, type HomePageItem, type HomeQuery } from '../feed/page/useHomePages';
import { tagIcon, tagLabel, useOpenTag } from '../feed/postTags';
import { useNewPost } from '../composer/newPost';
import { isKnownAdult } from '../gifts/nudges';
import { heldDim } from '../theme/MotionParts';
import { usePageWidth } from '../theme/pageWidth';
import { atHandle } from '../profile/handle';
import { useClosedHere } from '../parental/supervision';
import { openPerson } from '../social/openPerson';

interface UserRow {
  userId: string;
  username: string;
  displayName?: string | null;
  /** Their picture as the server resolves it: an uploaded photo, else their chosen avatar. */
  avatarUrl?: string | null;
  /** On search results: where whoever searched stands with them. The server suggests only strangers. */
  status?: FriendStatus;
}

/** The username under a name somebody chose; nobody without one is written twice. */
const under = (u: UserRow): string | null => (shownName(u) === u.username ? null : atHandle(u.username));

/** Someone you may know (`/friends/suggestions`), and how. */
interface Suggestion extends UserRow {
  mutualCount: number;
}

/** Where the searches you made are kept, on this device only. */
const SHOWN_RECENTS = 6;
/** Between two rows of a list on this page. */
const ROWS_GAP = 2;

interface LessonRow {
  /** The lesson a tap opens; a skill with none is not offered. */
  lessonId: string;
  /** Its course, so the lesson's results offer the next one on its path. */
  courseId: string;
  title: string;
}

/**
 * One search field for the whole app over five scopes: people (`/users/search`), posts (`/home/search`, FoundPosts.tsx)
 * and words (`/dictionary/search`) from the server, rate-limited, so they wait for two characters and a 250 ms typing
 * pause; lessons (the first course's skills, fetched once) and games (games/gameCards.ts) matched locally. Pending server
 * results are held in grey. With nothing typed it offers recent searches (this device only) and people you may know.
 *
 * Somebody who types that they want to hurt themselves is shown where help is. Those words are sent nowhere and not kept.
 */
export function SearchScreen({ onExit }: { onExit: () => void }): React.JSX.Element {
  const { client, user } = useAuth();
  const large = useLargeText();
  const searcher = user?.id ?? null;
  /*
   * Guests search words, lessons and games but not people: finding someone leads to befriending or messaging,
   * which needs an account, and the route refuses guests.
   */
  const { isGuest, require: mayDo } = useAccountGate();
  // A guest has no people to find, nor does a teen where the country keeps friends from their age (shared/src/country-rules.ts).
  const peopleClosed = useClosedHere('friends') !== null;
  const noPeople = isGuest || peopleClosed;
  // Nor are there posts for a teen where the country keeps the wall from their age.
  const noPosts = useClosedHere('posts') !== null;
  const scopes = useMemo(() => SCOPES.filter((s) => !(s === 'people' && noPeople) && !(s === 'posts' && noPosts)), [noPeople, noPosts]);
  const navigation = useNavigation<RootNavigation>();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const insets = useSafeAreaInsets();
  // Nothing floats over the foot of this page: its last row only has to clear the home indicator.
  const bottomInset = useScreenBottomInset(spacing.lg);
  const scrollRef = useRef<ScrollView>(null);

  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<Scope>('all');
  const [people, setPeople] = useState<UserRow[]>([]);
  const [words, setWords] = useState<SearchHit[]>([]);
  // The search the server has answered (or was not needed for); until it matches `asking`, results are pending.
  const [answered, setAnswered] = useState<string | null>(null);
  // Counts searches, so an answer arriving after a later search is ignored.
  const asked = useRef(0);
  // A search the server could not answer, which is not the same as one that found nothing.
  const [failure, setFailure] = useState<ApiError | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [recents, setRecents] = useState<string[]>([]);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  // How many pictures the grid found (null while loading); with none, the empty state suggests where to start.
  const [discovered, setDiscovered] = useState<number | null>(null);
  const screenWidth = usePageWidth();
  // People you may know are loading, so their place is held rather than flashing the empty prompt.
  const [suggestionsSettled, setSuggestionsSettled] = useState(false);

  /*
   * The empty field offers recent searches, read once from this device, and people you may know, fetched once (a
   * rate-limited friends-of-friends query that rarely changes).
   */
  useEffect(() => {
    let live = true;
    void deviceStore.get(SEARCH_RECENTS_KEY).then((raw) => {
      if (live) setRecents(recentsFor(raw, searcher));
    });
    if (noPeople) {
      // Guests, and teens kept from friends where they are, get no suggestions, so settle at once.
      setSuggestionsSettled(true);
    } else {
      void client.get<{ suggestions: Suggestion[] }>('/friends/suggestions').then((r) => {
        if (!live) return;
        if (r.ok) setSuggestions(r.data.suggestions);
        setSuggestionsSettled(true);
      });
    }
    return () => {
      live = false;
    };
  }, [client, noPeople, searcher]);

  /** Remember a search once it led somewhere or was submitted with the return key, for this account only. */
  const remember = useCallback(
    (term: string) => {
      if (needsCare(term)) return;
      setRecents((list) => {
        const next = pushRecent(list, term);
        if (searcher) void deviceStore.set(SEARCH_RECENTS_KEY, storedRecents(searcher, next));
        return next;
      });
    },
    [searcher],
  );

  const forgetRecents = useCallback(() => {
    setRecents([]);
    void deviceStore.remove(SEARCH_RECENTS_KEY);
  }, []);

  /* The course map is fetched once and filtered here: it does not change while typing. */
  const [allLessons, setAllLessons] = useState<LessonRow[]>([]);
  useEffect(() => {
    let live = true;
    void (async () => {
      const list = await client.get<{ courses: CourseSummary[] }>('/courses');
      if (!live || !list.ok) return;
      const first = list.data.courses[0];
      if (!first) return;
      const map = await client.get<CourseMap>(`/courses/${first.id}/map`);
      if (!live || !map.ok) return;
      const rows: LessonRow[] = [];
      for (const row of flattenMap(map.data)) {
        // A locked skill has no first lesson to open, so it is not offered.
        if (row.kind === 'node' && row.node.firstLessonId) {
          rows.push({ lessonId: row.node.firstLessonId, courseId: map.data.course.id, title: row.node.title });
        }
      }
      setAllLessons(rows);
    })();
    return () => {
      live = false;
    };
  }, [client]);

  // "all" is every scope the reader has.
  const wanted = useMemo(() => scopesToRun(scope).filter((s) => scopes.includes(s)), [scope, scopes]);
  const term = query.trim();
  const care = needsCare(term);
  // Who is looked for, without the "@" the app writes before a handle.
  const person = peopleQuery(query);
  const asksPeople = wanted.includes('people') && readyForServer(person) && !care;
  const asksPosts = wanted.includes('posts') && findsPosts(term) && !care;
  // The dictionary still answers whoever chose it: a word like that can be one to learn.
  const asksWords = wanted.includes('words') && readyForServer(term) && !(care && scope === 'all');
  // What the server is asked: nothing until enough is typed.
  const who = asksPeople ? person : null;
  const what = asksWords ? term : null;
  const posted = asksPosts ? term : null;
  /** This search, by name: what is asked of the server, in which scope, and which try at it. */
  const asking = `${scope}|${who ?? ''}|${what ?? ''}|${attempt}`;

  const run = useCallback(
    async (name: string, who: string | null, what: string | null) => {
      const mine = ++asked.current;
      setFailure(null);
      const [p, w] = await Promise.all([
        who !== null ? client.get<{ results: UserRow[] }>(`/users/search?q=${encodeURIComponent(who)}`) : null,
        what !== null ? client.get<SearchResult>(`/dictionary/search?q=${encodeURIComponent(what)}`) : null,
      ]);
      // Another search started meanwhile, so nobody is waiting on this answer.
      if (mine !== asked.current) return;
      setPeople(p?.ok ? p.data.results : []);
      setWords(w?.ok ? w.data.results : []);
      const refused = [p, w].find((r) => r && !r.ok);
      if (refused && !refused.ok) setFailure(refused.error);
      setAnswered(name);
    },
    [client],
  );

  /* One timer, reset on every keystroke and on a change of scope. */
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The posts' words, once the typing has paused.
  const [looked, setLooked] = useState<string | null>(null);
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setLooked(posted);
      void run(asking, who, what);
    }, 250);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // A retry runs the same search again: `asking` names the try as well.
  }, [asking, who, what, posted, run]);

  const wall = useHomePages(useMemo<HomeQuery>(() => ({ scope: 'community', section: 'all', words: looked }), [looked]), looked === null, undefined, true);
  // The last posts found stay until the next are here, so nothing under them jumps at every letter.
  const lastFound = useRef<HomePageItem[] | null>(null);
  if (wall.pages && looked !== null) lastFound.current = wall.pages;
  if (!asksPosts) lastFound.current = null;
  const findingPosts = asksPosts && (looked !== posted || (wall.pages === null && !wall.error));
  const found = { ...wall, pages: asksPosts ? (looked === null ? null : wall.pages) ?? lastFound.current : EMPTY };
  const anyPost = found.pages?.some((page) => page.type === 'post') === true;
  const namedTag = asksPosts ? tagNamed(term, (tag) => t(tagLabel(tag)), isKnownAdult(user)) : null;
  const openTag = useOpenTag();
  const compose = useNewPost();

  // The lessons are a list held here: matched on the letter just typed, with no wait.
  const lessons = useMemo(
    () => (wanted.includes('lessons') ? filterByLabel(allLessons, (l) => l.title, term) : []),
    [wanted, allLessons, term],
  );

  // Every game with a playable card: those with their own screens, and the learning games listed for this learner.
  const learnGames = useListedLearnGames();
  const cards = useMemo<GameCard[]>(
    () => [
      ...GAME_CARDS,
      ...learnGames.flatMap(({ game: g, ready }): GameCard[] => {
        const phone = PHONE_LEARN_GAMES[g.id];
        return phone ? [learnGameCard({ id: g.id, ...phone, mode: g.mode === 'solo' ? 'solo' : g.mode === 'multi' ? 'friends' : 'both', ready })] : [];
      }),
    ],
    [learnGames],
  );
  const games = useMemo(() => {
    if (!wanted.includes('games')) return [];
    return gameDestinations(cards).filter((g) => [g.labelKey, ...(g.alsoKeys ?? [])].some((key) => matches(t(key), term)));
  }, [wanted, cards, term, t]);

  const typed = term.length > 0;
  // The posts have the page to themselves, on a list of their own.
  const postsAlone = scope === 'posts' && asksPosts;
  // Sent to the server and not answered yet, from the letter just typed, through the pause, to the answer.
  const looking = ((asksPeople || asksWords) && answered !== asking) || findingPosts;
  // What the server last said is shown only where it is still what is asked for.
  const peopleShown = asksPeople ? people : NOBODY;
  const wordsShown = asksWords ? words : NO_WORDS;
  const failed = failure ?? (asksPosts && !findingPosts ? wall.error : null);
  const nothing =
    typed && !care && !looking && !failed && peopleShown.length === 0 && !anyPost && !namedTag && wordsShown.length === 0 && lessons.length === 0 && games.length === 0;
  // Somebody real can be missing beside what was found: said where only people are looked for, and where a name was typed
  // that nobody here has, only one like it.
  const named = peopleShown.some((u) => matches(u.username, person) || matches(u.displayName ?? '', person));
  const sayMissing = asksPeople && !looking && !failed && !nothing && (scope === 'people' || (!named && (peopleShown.length > 0 || HANDLE_LIKE.test(term))));
  // People, posts or words were wanted but not yet asked for, so nothing found means nothing searched yet.
  const tooShort = (wanted.includes('people') && !asksPeople) || (wanted.includes('posts') && !asksPosts) || (wanted.includes('words') && !asksWords);

  const following = useFollow(
    useCallback((userId, status) => {
      const stands = <T extends UserRow>(list: T[]): T[] => list.map((u) => (u.userId === userId ? { ...u, status } : u));
      setPeople(stands);
      setSuggestions(stands);
    }, []),
  );

  const section = (labelKey: TranslationKey, rows: React.ReactNode[]) =>
    rows.length === 0 ? null : (
      <View style={styles.section} key={labelKey}>
        <Text style={[styles.sectionTitle, dir.text, { color: colors.textSecondary }]} accessibilityRole="header">
          {t(labelKey)}
        </Text>
        <View style={styles.rows}>{rows}</View>
      </View>
    );

  /**
   * A line with the query highlighted, folded the way searches match (@kurda/shared search-highlight.ts), so
   * "serk" marks inside "berserker".
   */
  const marked = (text: string, found: string = term): React.ReactNode =>
    typed && found
      ? matchedParts(text, found).map((part, i) =>
          part.match ? (
            <Text key={i} style={[styles.match, { color: colors.textPrimary }]}>
              {part.text}
            </Text>
          ) : (
            part.text
          ),
        )
      : text;

  const row = (key: string, left: React.ReactNode, title: string, sub: string | null, onPress: () => void, label: string, found: string = term, onward = true) => (
    <Pressable
      key={key}
      onPress={() => {
        if (typed) remember(query);
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.row, !onward && !large && styles.beside, { flexDirection: dir.row }, pressed && { backgroundColor: colors.controlTrack }]}
    >
      {left}
      <View style={styles.rowMain}>
        <Text style={[styles.rowTitle, dir.text, { color: colors.textPrimary }]} numberOfLines={1}>
          {marked(title, found)}
        </Text>
        {sub ? (
          <Text style={[styles.rowSub, dir.free, { color: colors.textSecondary }]} numberOfLines={large ? 3 : /\s/.test(sub) ? 2 : 1}>
            {marked(sub, found)}
          </Text>
        ) : null}
      </View>
      {onward ? <Icon name="chevron-right" size={16} color={colors.textSecondary} style={dir.flip ?? undefined} grows /> : null}
    </Pressable>
  );

  /**
   * Somebody, with the button that follows them beside the row, or under it in large letters: a screen reader reaches
   * only the outer of two nested buttons.
   */
  const personRow = (key: string, u: UserRow, sub: string | null, found?: string) => (
    <View key={key} style={[styles.person, large ? styles.personLarge : { flexDirection: dir.row }]}>
      {row(
        key,
        <Avatar name={shownName(u)} size={40} photoUrl={u.avatarUrl ?? undefined} />,
        shownName(u),
        sub,
        () => openPerson(navigation, u.userId, u),
        shownName(u),
        found,
        false,
      )}
      <View style={{ flexDirection: dir.row, justifyContent: 'flex-end' }}>
        <FollowButton person={{ userId: u.userId, name: shownName(u), status: u.status ?? 'none' }} following={following} />
      </View>
    </View>
  );

  /** A glyph in a soft circle the size of an avatar, so every row's text starts at the same place. */
  const glyph = (name: IconName) => (
    <View style={[styles.glyph, { backgroundColor: colors.controlTrack }]}>
      <Icon name={name} size={20} color={colors.textPrimary} />
    </View>
  );

  /** The tag a search names, which opens Community narrowed to it. */
  const tagRow = namedTag ? row(`t-${namedTag}`, glyph(tagIcon(namedTag)), t(tagLabel(namedTag)), null, () => openTag(namedTag), t(tagLabel(namedTag))) : null;

  const help = care ? (
    <GlassCard style={styles.helpCard}>
      <View style={styles.help}>
        <View style={[styles.helpHead, { flexDirection: dir.row }]}>
          <Icon name="lifebuoy" size={28} color={colors.accentText} />
          <Text style={[styles.helpTitle, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
            {t('report.help.title')}
          </Text>
        </View>
        <Text style={[styles.helpWords, dir.text, { color: colors.textPrimary }]}>{t('report.help.body')}</Text>
        <ClayButton label={t('report.help.find')} tone="primary" size="large" icon="globe" onPress={() => void Linking.openURL(HELPLINE_URL)} />
      </View>
    </GlassCard>
  ) : null;

  return (
    <GradientBackground>
      <View style={[styles.controls, { paddingTop: insets.top + spacing.xs }]}>
        {/* Back, and the field in the magnifier's place, with the keyboard up at once. */}
        <View style={[styles.bar, { flexDirection: dir.row }]}>
          <BackButton onPress={onExit} />
          <View style={styles.fieldWrap}>
            <SearchField
              value={query}
              onChangeText={setQuery}
              label={t('search.title')}
              placeholder={t('search.placeholder')}
              onSubmit={() => remember(query)}
              autoFocus
              floating
            />
          </View>
        </View>
        <Chips options={scopes} value={scope} onChange={setScope} labelOf={(s) => t(SCOPE_LABEL[s])} />
      </View>

      {postsAlone ? (
        <FoundGrid
          read={found}
          foot={bottomInset}
          head={tagRow ? <View style={styles.gridHead}>{tagRow}</View> : null}
          empty={
            <EmptyState
              scene="duck"
              title={t('search.empty', { query: term })}
              action={{
                label: t('post.open'),
                onPress: () => {
                  if (mayDo('post')) compose();
                },
              }}
            />
          }
          onOpened={() => remember(query)}
        />
      ) : null}

      <ScrollView
        ref={scrollRef}
        style={postsAlone ? styles.hidden : null}
        contentContainerStyle={[styles.content, { paddingBottom: bottomInset }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
        {help}

        {!typed && recents.length > 0 ? (
          <View style={styles.section}>
            <View style={[styles.sectionHead, { flexDirection: dir.row }]}>
              <Text style={[styles.sectionTitle, dir.text, { color: colors.textSecondary }]} accessibilityRole="header">
                {t('search.recent')}
              </Text>
              <Pressable
                onPress={forgetRecents}
                accessibilityRole="button"
                accessibilityLabel={t('search.clearRecent')}
                /*
                 * A single 18 pt line alone at its line's end: it reaches a full fingertip up and sideways, and
                 * down only half the 4 to the first recent search.
                 */
                hitSlop={reachSlop(null, 18, { edge: REACH_OPEN, limit: { bottom: spacing.xs / 2 } })}
                style={({ pressed }) => pressed && heldDim}
              >
                <Text style={[styles.sectionAction, { color: colors.textPrimary }]}>{t('search.clearRecent')}</Text>
              </Pressable>
            </View>
            <View style={styles.rows}>
              {/* Each 44 tall and 2 apart: each reaches toward the next only half of that. */}
              <ReachGroup rowGap={ROWS_GAP}>
                {recents.slice(0, SHOWN_RECENTS).map((term) => (
                  <Pressable
                    key={term}
                    onPress={() => setQuery(term)}
                    accessibilityRole="button"
                    accessibilityLabel={term}
                    style={({ pressed }) => [styles.recent, { flexDirection: dir.row }, pressed && { backgroundColor: colors.controlTrack }]}
                  >
                    <Icon name="history" size={20} color={colors.textSecondary} grows />
                    <Text style={[styles.rowTitle, styles.rowMain, dir.free, { color: colors.textPrimary }]} numberOfLines={1}>
                      {term}
                    </Text>
                  </Pressable>
                ))}
              </ReachGroup>
            </View>
          </View>
        ) : null}

        {!typed && suggestions.length > 0
          ? section(
              'friends.suggestions',
              suggestions.slice(0, 5).map((u) =>
                personRow('s-' + u.userId, u, u.mutualCount > 0 ? mutualText(t, u.mutualCount, locale) : under(u)),
              ),
            )
          : null}

        {!typed && !suggestionsSettled ? <SuggestionsSkeleton /> : null}

        {/* Kept while a search is typed, so clearing it does not ask for the pictures again. */}
        <View style={[styles.discover, typed && styles.hidden]}>
          <DiscoverGrid width={screenWidth} onCount={setDiscovered} />
        </View>

        {!typed && suggestionsSettled && recents.length === 0 && suggestions.length === 0 && discovered === 0 ? (
          <EmptyState scene="hoopoe" title={t('search.start')} />
        ) : null}

        {section(
          'search.scope.people',
          peopleShown.map((u) => personRow('p-' + u.userId, u, under(u), person)),
        )}
        {sayMissing ? <MissingNote /> : null}

        {scope === 'all' && asksPosts && (tagRow || anyPost) ? (
          <View style={styles.section}>
            <View style={[styles.sectionHead, { flexDirection: dir.row }]}>
              <Text style={[styles.sectionTitle, dir.text, { color: colors.textSecondary }]} accessibilityRole="header">
                {t('search.scope.posts')}
              </Text>
              {anyPost ? (
                <Pressable
                  onPress={() => setScope('posts')}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('feed.seeAllSaved')}, ${t('search.scope.posts')}`}
                  hitSlop={reachSlop(null, 18, { edge: REACH_OPEN, limit: { bottom: spacing.xs / 2 } })}
                  style={({ pressed }) => pressed && heldDim}
                >
                  <Text style={[styles.sectionAction, { color: colors.textPrimary }]}>{t('feed.seeAllSaved')}</Text>
                </Pressable>
              ) : null}
            </View>
            {tagRow}
            <View style={styles.discover}>
              <FoundCards read={found} width={screenWidth} onOpened={() => remember(query)} />
            </View>
          </View>
        ) : null}

        {section(
          'search.scope.words',
          wordsShown.map((w) =>
            row(
              'w-' + w.entryId,
              glyph('text'),
              w.headword,
              w.definitionEn ?? w.definitionKu,
              () => navigation.navigate('DictionaryWord', { entryId: w.entryId }),
              w.headword,
            ),
          ),
        )}

        {section(
          'search.scope.lessons',
          lessons.map((l) =>
            row(
              'l-' + l.lessonId,
              glyph('book'),
              l.title,
              null,
              () => navigation.navigate('Lesson', { lessonId: l.lessonId, courseId: l.courseId }),
              l.title,
            ),
          ),
        )}

        {section(
          'search.scope.games',
          games.map((g) => {
            // Two ways into one game under one name are told apart by the word on the card's button.
            const way = wayWord(cards, g.key);
            const name = t(g.labelKey);
            return row(
              'g-' + g.key,
              glyph(g.icon),
              name,
              way ? t(way) : null,
              () => (g.route === 'WhoAmI' && g.params ? navigation.navigate('WhoAmI', g.params) : navigation.navigate(g.route)),
              way ? `${name}, ${t(way)}` : name,
            );
          }),
        )}

        {/* Still waiting on the server: its rows in grey, where they will be. */}
        {looking && peopleShown.length === 0 && !anyPost && wordsShown.length === 0 ? <ResultsSkeleton /> : null}

        {nothing && !postsAlone ? (
          tooShort ? (
            <EmptyState scene="hoopoe" title={t('search.keepTyping')} />
          ) : asksPeople ? (
            <NobodyFound title={t('search.empty', { query: term })} />
          ) : (
            <EmptyState scene="duck" title={t('search.empty', { query: term })} />
          )
        ) : null}

        {typed && !looking && failed && !postsAlone ? (
          <ErrorRetry
            message={describeError(failed, t)}
            onRetry={() => {
              if (wall.error) void wall.refresh();
              if (failure) setAttempt((n) => n + 1);
            }}
          />
        ) : null}
      </ScrollView>
    </GradientBackground>
  );
}

/** What only a username holds, never a word looked up. */
const HANDLE_LIKE = /[@\d._]/;

/** No answer from the server, or none wanted: a stable empty list, so nothing re-renders for it. */
const NOBODY: UserRow[] = [];
const NO_WORDS: SearchHit[] = [];
const EMPTY: HomePageItem[] = [];

/** People you may know, in grey: the heading and five rows at the rows' own size. */
function SuggestionsSkeleton(): React.JSX.Element {
  return <RowsSkeleton rows={5} testID="search-suggestions-loading" />;
}

/** A pending search in grey: a heading and three rows, where its first results will be. */
function ResultsSkeleton(): React.JSX.Element {
  return <RowsSkeleton rows={3} testID="search-looking" />;
}

/** A section in grey: its heading and `rows` rows at the rows' own size. */
function RowsSkeleton({ rows, testID }: { rows: number; testID: string }): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  const start = { alignItems: dir.row === 'row-reverse' ? 'flex-end' : 'flex-start' } as const;
  return (
    <View style={styles.section} accessibilityLabel={t('common.loading')} testID={testID}>
      <SkeletonText size={typography.sizes.text} width={140} style={[styles.sectionTitleSkeleton, start]} />
      <View style={styles.rows}>
        {Array.from({ length: rows }, (_, i) => i).map((i) => (
          <View key={i} style={[styles.row, { flexDirection: dir.row }]}>
            <Skeleton width={40} height={40} radius={radii.pill} />
            <View style={styles.rowMain}>
              <SkeletonText size={typography.sizes.text} width={i % 2 ? '36%' : '48%'} style={start} />
              <SkeletonText size={typography.sizes.text} width={i % 2 ? '52%' : '30%'} style={start} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  controls: { paddingHorizontal: layout.gutter, gap: spacing.ms, paddingBottom: spacing.xs },
  bar: { alignItems: 'center', gap: spacing.sm },
  fieldWrap: { flex: 1 },
  content: { paddingHorizontal: spacing.sm, paddingTop: spacing.md, gap: spacing.lg },
  section: { gap: spacing.xs },
  sectionHead: { alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { ...sectionLabel, paddingHorizontal: spacing.sm },
  sectionTitleSkeleton: { paddingHorizontal: spacing.sm },
  sectionAction: { paddingHorizontal: spacing.sm, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  rows: { gap: ROWS_GAP },
  // Edge to edge, out past the list's own inset.
  discover: { marginHorizontal: -spacing.sm },
  hidden: { display: 'none' },
  gridHead: { paddingHorizontal: spacing.sm, paddingBottom: spacing.sm },
  helpCard: { marginHorizontal: spacing.sm },
  help: { gap: spacing.md },
  helpHead: { alignItems: 'center', gap: spacing.ms },
  helpTitle: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  helpWords: { fontSize: typography.sizes.text },
  // Its button ends where the other rows' chevrons do.
  person: { alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.sm },
  personLarge: { alignItems: 'stretch', paddingBottom: spacing.sm },
  row: {
    alignItems: 'center',
    gap: spacing.ms,
    minHeight: 56,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
  },
  beside: { flex: 1, minWidth: 0, paddingHorizontal: 0 },
  recent: { alignItems: 'center', gap: spacing.ms, minHeight: MIN_TOUCH_TARGET, borderRadius: radii.md, paddingHorizontal: spacing.sm + 2 },
  glyph: { width: 40, height: 40, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  rowMain: { flex: 1, gap: 2 },
  rowTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium },
  rowSub: { fontSize: typography.sizes.text },
  /** The part of a line that matches the query. */
  match: { fontWeight: typography.weights.bold },
});
