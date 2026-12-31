import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { gameEmblemHue, gameOfTheDay, localeDir, type DailyPlays, type GameEmblem, type HueName } from '@kurda/shared';
import { useLocale, useT, type Translate } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { Button, LinkButton } from '../components/Button';
import { useAuth } from '../auth/AuthProvider';
import { LearnHeader } from '../learn/LearnHeader';
import { ChevronIcon } from '../components/icons';
import { JoinCodeEntry } from '../play/JoinCode';
import { ParentalNote, useParentalOff } from '../parental/ParentalNote';
import { WEB_LEARN_GAMES, useLearnGamesListing } from '../games/learnGames';
import { GameArt } from '../games/GameArt';
import { GameStamp } from '../games/GameStamp';
import { StampRing, type RingWords } from '../games/StampRing';
import { RingSkeleton } from '../games/RingSkeleton';
import { ringStampWidth, useRingRoom } from '../games/ringRoom';
import { PodiumArt } from '../games/PodiumArt';
import { PlayOnLink, Postmark, useDailyPlays } from '../games/dailyRound';
import { durationInWords } from '../lib/timeWords';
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

/** A game as its stamp on the ring shows it, its words already in the reader's language. */
interface RingGame {
  id: GameEmblem;
  name: string;
  hue: HueName;
  meaning: string | null;
  /** What the game is, printed on the back of its stamp. */
  body: string;
  /** Who it is played with. */
  company: string;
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
  'cloud-flight': 'games.flight.meaning',
};

/** What a game's name means in the reader's language, or null when there is nothing to add. */
function meaningOf(game: GameEntry, t: Translate): string | null {
  const key = MEANING[game.id];
  const meaning = key ? t(key) : null;
  return meaning && meaning !== t(game.nameKey) ? meaning : null;
}

/**
 * The front game's ways in as buttons under the ring: the first solid, a second quiet, side by side so the row keeps
 * its height as the ring turns. Signed out, every game needs an account for its score, so the one button leads to
 * signing in.
 */
function Ways({ game, signedIn }: { game: GameEntry; signedIn: boolean }): React.JSX.Element {
  const t = useT();
  // A teen whose parent switched online games off keeps the solo ways in; the note under the ring says why.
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
      {ways.map((way, i) => (
        // Named with the game, since "Play" alone names no game.
        <Link key={way.href} to={way.href} className={`btn btn-lg ${i === 0 ? 'btn-primary' : 'btn-secondary'}`} aria-label={`${name}, ${t(way.labelKey)}`}>
          {t(way.labelKey)}
        </Link>
      ))}
    </div>
  );
}

/** One round of each game a day without Hevalo+: said under the ring, played or not, with when the next rounds come. */
function DailyLine({ plays }: { plays: DailyPlays }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  return (
    <p className="gp-daily">
      {t('games.daily.note', { duration: durationInWords(plays.resetsInSec, t, locale) })} <PlayOnLink inline />
    </p>
  );
}

/**
 * Learn's Games group (/app/games), as on the phone (mobile/src/games/GamesScreen.tsx): every playable game as a stamp on a
 * turning ring (games/StampRing.tsx), starting on today's game, with the front game's ways in under it and its cover in
 * the row beneath; then the code entry and rankings. Turning the front stamp over says what the game is. A game whose
 * round today is played wears a postmark, as a used stamp does, and still opens: a round begun can be gone back to, and a
 * friend's game joined.
 *
 * Every game needs an account, since the server scores against the player; visitors see every game, and its button
 * leads to signing in. Games still short of content are named in a row at the foot, so the ring holds only what opens.
 * Until the list of games is known the ring's skeleton holds its place. Stories have their own group.
 */
export function Games(): React.JSX.Element {
  const { status } = useAuth();
  const signedIn = status === 'signedIn';
  const t = useT();
  const dir = localeDir(useLocale());
  const gamesOff = useParentalOff('games');
  const [ringBox, room] = useRingRoom();
  const width = ringStampWidth(room);
  // The learning games (games/learnGames.tsx), each with whether it can be played yet: none are listed until all have
  // been counted, or the last count is remembered, so the ring never rearranges in view.
  const { games: learnGames, known: settled, failed, reload } = useLearnGamesListing();
  // A ring that had to be waited for fades up where its skeleton stood; one known at once is simply there.
  const [arrives] = useState(!settled);
  const { plays } = useDailyPlays();
  const played = new Set<string>(plays?.used);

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
    hue: gameEmblemHue(g.id),
    meaning: meaningOf(g, t),
    body: t(g.bodyKey),
    company: g.company.map((c) => t(c === 'solo' ? 'games.filter.solo' : 'games.filter.friends')).join(' \u00b7 '),
  }));
  const words: RingWords = {
    label: t('games.title'),
    slide: t('games.ring.slide'),
    about: (name) => t('games.ring.about', { name }),
    previous: t('games.ring.previous'),
    next: t('games.ring.next'),
  };

  return (
    <div className="container game-page gp">
      <LearnHeader view="games" />

      <section ref={ringBox} className="gp-ring-section" aria-labelledby="gp-games-label">
        <h2 id="gp-games-label" className="sr-only">
          {t('games.title')}
        </h2>
        {!settled ? (
          <RingSkeleton width={width} dir={dir} />
        ) : front ? (
          <div className={arrives ? 'gp-ring-arrives' : undefined}>
            {/* Today's game says so while it is in front; the line keeps its room so nothing moves when it goes. */}
            <p className={`gp-today${front === today ? '' : ' is-away'}`} aria-hidden={front === today ? undefined : true}>
              {t('games.featured')}
            </p>
            <StampRing
              items={ring}
              front={frontIndex}
              onFront={(i) => setChosen(open[i]?.id ?? null)}
              width={width}
              dir={dir}
              words={words}
              // Only the stamp in front moves; the rest rest. Its cover grows into the game's page.
              face={(g, isFront) => (
                <GameStamp game={g.id} name={g.name} meaning={g.meaning} width={width} large moving={isFront} coverRef={isFront ? cover : undefined}>
                  {played.has(g.id) && (
                    <>
                      <Postmark className="gp-postmark" />
                      <span className="sr-only">{t('games.daily.played')}</span>
                    </>
                  )}
                </GameStamp>
              )}
              back={(g) => (
                <>
                  <p className="gp-ring-back-name" dir="auto" aria-hidden="true">
                    {g.name}
                  </p>
                  <p className="gp-ring-back-body">{g.body}</p>
                  <p className="gp-ring-back-company">{g.company}</p>
                </>
              )}
              thumb={(g) => <GameArt game={g.id} size={28} />}
            >
              <Ways key={front.id} game={front} signedIn={signedIn} />
            </StampRing>
            {plays && <DailyLine plays={plays} />}
          </div>
        ) : null}
        {/* With no list and none remembered, the three games of its own stand on the ring and the gap is said. */}
        {failed && (
          <div className="gp-load-failed" role="status">
            <p>{t('error.offline')}</p>
            <Button variant="secondary" size="sm" onClick={reload}>
              {t('common.retry')}
            </Button>
          </div>
        )}
      </section>

      <div className="gp-quick">
        {/* A friend's code into their game: one way in for every online game, unless a teen's parent switched those off. */}
        {gamesOff ? <ParentalNote control="games" compact /> : <JoinCodeEntry />}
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
