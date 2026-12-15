import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { gameOfTheDay, localeDir, type GameEmblem } from '@kurda/shared';
import { useLocale, useT, type Translate } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { LinkButton } from '../components/Button';
import { useAuth } from '../auth/AuthProvider';
import { LearnHeader } from '../learn/LearnHeader';
import { ChevronIcon } from '../components/icons';
import { JoinCodeEntry } from '../play/JoinCode';
import { ParentalNote, useParentalOff } from '../parental/ParentalNote';
import { WEB_LEARN_GAMES, useListedLearnGames } from '../games/learnGames';
import { GameArt } from '../games/GameArt';
import { StampRing, type RingGame } from '../games/StampRing';
import { PodiumArt } from '../games/PodiumArt';
import { useGrowsFrom } from '../lib/viewTransition';
import '../games/games-page.css';

/** Who a game is played with, said with its stamp. */
type Company = 'solo' | 'friends';

/** A game as the page lists it, with catalogue keys resolved at render, since the list is built once at module load. */
export interface GameEntry {
  id: GameEmblem;
  nameKey: MessageKey;
  /** One line about it, read with its stamp to a screen reader, which sees no cover. */
  lineKey: MessageKey;
  /** What it is in full, under the featured stamp and wherever its ways in are offered. */
  bodyKey: MessageKey;
  /** Its ways in, one per page it has; a game whose page asks how to play has one. */
  ways: ReadonlyArray<{ labelKey: MessageKey; href: string }>;
  company: readonly Company[];
  /** False while it lacks approved content: listed, but not opened. */
  ready: boolean;
}

/** The three original games, each with its own pages, rules and tables (see games/registry.ts). */
const CLASSICS: readonly GameEntry[] = [
  {
    id: 'peyvok',
    nameKey: 'games.wordle.name',
    lineKey: 'games.card.wordle',
    bodyKey: 'games.wordle.body',
    ways: [
      { labelKey: 'games.mode.solo', href: '/app/games/peyvok' },
      { labelKey: 'games.mode.online', href: '/app/games/peyvok-battle' },
    ],
    company: ['solo', 'friends'],
    ready: true,
  },
  {
    id: 'rhyme',
    nameKey: 'games.rhyme.name',
    lineKey: 'games.card.rhyme',
    bodyKey: 'games.rhyme.body',
    ways: [
      { labelKey: 'games.mode.solo', href: '/app/games/rhyme' },
      { labelKey: 'games.mode.online', href: '/app/games/rhyme-match' },
    ],
    company: ['solo', 'friends'],
    ready: true,
  },
  {
    id: 'race',
    nameKey: 'games.race.name',
    lineKey: 'games.card.race',
    bodyKey: 'games.race.body',
    ways: [{ labelKey: 'games.play', href: '/app/games/race' }],
    company: ['solo'],
    ready: true,
  },
];

/** Today's featured game: one of the playable ones, a different one each day and the same for everyone; none when nothing is playable. */
export function featuredGame(games: readonly GameEntry[], now: number): GameEntry | null {
  const ready = games.filter((g) => g.ready);
  const today = gameOfTheDay(ready.length, now);
  return today === null ? null : ready[today]!;
}

/**
 * What each game's name means, in the reader's language. Names are Kurmancî everywhere ("Xapînok", not "Impostor"), so
 * the line explains them; Peyvok means only itself, and in a Kurdish interface the meaning is not repeated.
 */
const MEANING: Partial<Record<GameEmblem, MessageKey>> = {
  rhyme: 'games.rhyme.meaning',
  race: 'games.race.meaning',
  'memory-thief': 'games.memory.meaning',
  detective: 'games.detective.meaning',
  'last-letter': 'games.lastLetter.meaning',
  impostor: 'games.impostor.meaning',
  'who-am-i': 'games.whoAmI.meaning',
  quiz: 'games.quiz.meaning',
};

/** What a game's name means in the reader's language, or null when there is nothing to add. */
function meaningOf(game: GameEntry, t: Translate): string | null {
  const key = MEANING[game.id];
  const meaning = key ? t(key) : null;
  return meaning && meaning !== t(game.nameKey) ? meaning : null;
}

/** The front stamp: the phone app's width on a phone, growing with the page to a width that still reads as one stamp. */
const RING_STAMP = 228;
const RING_STAMP_WIDEST = 272;
const RING_SHARE = 0.3;
/** Air either side of the front stamp, so its neighbours always show. */
const RING_AIR = 32;
/** The least room the ring is laid out for; a narrower page is cut at its edges rather than squeezed. */
const LEAST_ROOM = 240;
/** A 320px phone's room less its gutters, the guess when the window will not say how wide it is. */
const PHONE_ROOM = 288;
/** The page's widest column and its gutters (`--container` in styles/tokens.css, `.container` in styles/base.css). */
const COLUMN = 1120;
const GUTTER = { phone: 16, wide: 24, phoneUpTo: 640 } as const;

/** The front stamp's width in the page's room: the phone app's on a phone, a little wider on a wide page, never to its edge. */
export function ringStampWidth(across: number): number {
  const room = Math.max(LEAST_ROOM, across);
  return Math.min(Math.max(RING_STAMP, Math.round(room * RING_SHARE)), RING_STAMP_WIDEST, room - RING_AIR * 2);
}

/** The page's room judged from the window alone, for the first draw before measuring. */
function roomFromWindow(): number {
  const across = typeof window === 'undefined' ? 0 : window.innerWidth;
  if (!(across > 0)) return PHONE_ROOM;
  return Math.min(across, COLUMN) - (across <= GUTTER.phoneUpTo ? GUTTER.phone : GUTTER.wide) * 2;
}

/**
 * The room the page's column has for stamps, and the ref of the measured box. A stamp's perforations are counted out for
 * its width, so it must be known here: guessed from the window, measured before the first draw is shown so the ring
 * never changes size, then followed on resize. Without an observer or layout the guess stands.
 */
function useRoom(): [React.RefObject<HTMLDivElement | null>, number] {
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(roomFromWindow);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = (): void => {
      const across = el.clientWidth;
      if (across > 0) setRoom(across);
    };
    measure();
    if (typeof ResizeObserver !== 'function') return;
    const watching = new ResizeObserver(measure);
    watching.observe(el);
    return () => watching.disconnect();
  }, []);
  return [box, room];
}

/**
 * The front game's ways in as buttons under the ring: the first solid, a second quiet. Signed out, every game needs an
 * account for its score, so the one button leads to signing in.
 */
function Ways({ game, signedIn }: { game: GameEntry; signedIn: boolean }): React.JSX.Element {
  const t = useT();
  // A teen whose parent switched online games off keeps the solo ways in, and is told why the others are gone.
  const onlineOff = useParentalOff('games');
  if (!signedIn) {
    return (
      <div className="gp-ways">
        <Link to="/login" state={{ from: '/app/games' }} className="btn btn-primary btn-lg">
          {t('games.signInToPlay')}
        </Link>
      </div>
    );
  }
  const name = t(game.nameKey);
  const ways = onlineOff ? game.ways.filter((w) => w.labelKey !== 'games.mode.online') : game.ways;
  return (
    <div className="gp-ways">
      {onlineOff && ways.length < game.ways.length && <ParentalNote compact />}
      {ways.map((way, i) => (
        // Named with the game, since "Play" alone names no game.
        <Link key={way.href} to={way.href} className={`btn btn-lg ${i === 0 ? 'btn-primary' : 'btn-secondary'}`} aria-label={`${name}, ${t(way.labelKey)}`}>
          {t(way.labelKey)}
        </Link>
      ))}
    </div>
  );
}

/**
 * Learn's Games group (/app/games), as on the phone (mobile/src/learn/GamesView.tsx): every playable game as a stamp on a
 * turning ring (games/StampRing.tsx), starting on today's game, with the front game's ways in under it and its cover in
 * the row beneath; then the code entry and rankings. Turning the front stamp over says what the game is.
 *
 * Every game needs an account, since the server scores against the player; visitors see every game, and its button
 * leads to signing in. Games still short of content are named in a row at the foot, so the ring holds only what opens.
 * Stories have their own group.
 */
export function Games(): React.JSX.Element {
  const { status } = useAuth();
  const signedIn = status === 'signedIn';
  const t = useT();
  const dir = localeDir(useLocale());
  const gamesOff = useParentalOff('games');
  const [ringBox, room] = useRoom();
  const width = ringStampWidth(room);
  // The learning games (games/learnGames.tsx), each with whether it can be played yet.
  const learnGames = useListedLearnGames();

  const games = useMemo<GameEntry[]>(
    () => [
      ...CLASSICS,
      ...learnGames.flatMap(({ game, ready }): GameEntry[] => {
        const web = WEB_LEARN_GAMES[game.id];
        if (!web) return [];
        return [
          {
            id: game.id as GameEmblem,
            nameKey: web.nameKey,
            lineKey: web.lineKey,
            bodyKey: web.bodyKey,
            ways: [{ labelKey: 'games.play', href: web.href }],
            company: web.modes.map((m) => (m === 'solo' ? 'solo' : 'friends')),
            ready,
          },
        ];
      }),
    ],
    [learnGames],
  );
  const open = games.filter((g) => g.ready);
  const soon = games.filter((g) => !g.ready);
  // No learning game is listed until all have been counted, then all are, ready or not.
  const settled = learnGames.length > 0;
  const today = featuredGame(games, Date.now());
  // The ring starts on today's game and stays wherever the reader turns it.
  const [chosen, setChosen] = useState<GameEmblem | null>(null);
  const frontIndex = Math.max(0, open.findIndex((g) => g.id === (chosen ?? today?.id)));
  const front = open[frontIndex] ?? null;
  // The cover travels to the game page's head and back (lib/viewTransition.tsx), from the stamp or a button under it. A
  // visitor's press leads to signing in, where no cover is waited for.
  const cover = useGrowsFrom(settled && signedIn && front ? `game:${front.id}` : null, { within: '.gp-ring-section' });
  const ring: RingGame[] = open.map((g) => ({
    id: g.id,
    name: t(g.nameKey),
    meaning: meaningOf(g, t),
    body: t(g.bodyKey),
    company: g.company.map((c) => t(c === 'solo' ? 'games.filter.solo' : 'games.filter.friends')).join(' \u00b7 '),
  }));

  return (
    <div className="container game-page gp">
      <LearnHeader view="games" />

      <section ref={ringBox} className="gp-ring-section" aria-labelledby="gp-games-label">
        <h2 id="gp-games-label" className="sr-only">
          {t('games.title')}
        </h2>
        {front && (
          <>
            {/* Today's game says so while it is in front; the line keeps its room so nothing moves when it goes. */}
            <p className={`gp-today${front === today ? '' : ' is-away'}`} aria-hidden={front === today ? undefined : true}>
              {t('games.featured')}
            </p>
            <StampRing
              games={ring}
              front={frontIndex}
              onFront={(i) => setChosen(open[i]?.id ?? null)}
              width={width}
              dir={dir}
              ready={settled}
              coverRef={cover}
            >
              <Ways key={front.id} game={front} signedIn={signedIn} />
            </StampRing>
          </>
        )}
      </section>

      <div className="gp-quick">
        {/* A friend's code into their game: one way in for every online game, unless a teen's parent switched those off. */}
        {gamesOff ? <ParentalNote compact /> : <JoinCodeEntry />}
        {/* XP, the weekly league and Zêr. */}
        <Link to="/app/rankings" className="games-rankings">
          <PodiumArt className="games-rankings-art" />
          <span className="games-rankings-text">
            <span className="games-rankings-title">{t('nav.rankings')}</span>
            <span className="games-rankings-sub">{t('learn.rankingsSub')}</span>
          </span>
          <ChevronIcon size={16} className="games-rankings-go" />
        </Link>
      </div>

      {soon.length > 0 && (
        <section className="gp-soon" aria-labelledby="gp-soon-title">
          <h2 id="gp-soon-title" className="gp-label">
            {t('games.comingSoon')}
          </h2>
          <ul className="gp-soon-list">
            {soon.map((g) => (
              <li key={g.id}>
                <article className="gp-soon-item is-soon">
                  <GameArt game={g.id} size={40} />
                  <h3 className="gp-soon-name" dir="auto">
                    {t(g.nameKey)}
                  </h3>
                </article>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!signedIn && (
        <div className="cta" style={{ marginTop: 40 }}>
          <h2 className="h-section">{t('games.playAndScore')}</h2>
          <p>{t('games.cta.body')}</p>
          <LinkButton to="/register" size="lg">
            {t('auth.register.title')}
          </LinkButton>
        </div>
      )}
    </div>
  );
}
