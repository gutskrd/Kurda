import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  COUCH_DECK_EXCLUDE_MAX,
  COUCH_WAYS,
  readEveryDialect,
  couchCastVote,
  couchGuess,
  couchNextClue,
  couchPoint,
  couchReader,
  couchSecondTimeUp,
  couchSeen,
  couchStart,
  couchSuspects,
  couchToVote,
  couchTotals,
  couchVoter,
  type CouchCard,
  type CouchDeck,
  type CouchOffer,
  type CouchSettings,
  type CouchState,
  type GameDialect,
  type GameDifficulty,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { describeError } from '../lib/api';
import type { ApiError } from '../lib/types';
import { ImpostorIcon } from '../components/icons';
import { ErrorState, Loading } from '../components/states';
import type { DealRefusal } from '../games/DealRefused';
import { useDailyRound, type DailyRound } from '../games/dailyRound';
import { LeaveCouch } from '../games/LeaveCouch';
import { useT } from '../i18n/I18nProvider';
import { useAsksBeforeLeaving } from '../layouts/BackButton';
import { PartyPage } from '../party/PartyPage';
import { UNDO_MS, cardsLeft, freshSeed, keep, leftFits, showsOutcome, type CardsLeft, type Evening, type Take } from './couchEvening';
import { Held, UndoBar } from './CouchParts';
import { Clues, Deal, Talk } from './CouchRound';
import { CouchSetup } from './CouchSetup';
import { Guess, OpenVote, SecondVote, SecretVote } from './CouchVote';
import { CouchReveal } from './CouchReveal';
import './couch.css';

/**
 * Impostor on one phone passed round a room (/app/games/impostor?couch=1), playing the rules in
 * shared/src/games/impostor/couch.ts with an evening of server-dealt word cards: reading cards, clues, the vote, the
 * caught impostor's guess and the reveal with scores.
 *
 * Privacy on a shared screen: a card shows only while pressed and hides on release, page switch or lock; a blank
 * screen with the next name sits between players; cards live in memory only and names stay on this phone; draws use
 * the browser's crypto random numbers.
 *
 * Going to the vote and each vote can be undone for UNDO_MS; a tap that would reveal something waits out that window
 * first, and the impostor's guess is confirmed instead. With two impostors, catching one starts a timed second vote.
 * The way to play is set for the evening, so a card without a second word plays one plain round. New batches exclude
 * tonight's words. A batch is the day's round of the game without Hevalo+ (games/dailyRound.tsx), played to its last
 * card, a change of players or rules included. Rounds here earn nothing, since the phone holds every card. Leaving a round under way asks first,
 * since its cards and points go with the page.
 */

export function Couch(): React.JSX.Element {
  const [underWay, setUnderWay] = useState(false);
  // where leaving would go, while the room is being asked whether it means it
  const [leaving, setLeaving] = useState<string | null>(null);
  const ask = (): void => setLeaving('/app/games');
  // the way back in a phone's top bar is asked the same question as the page's own
  useAsksBeforeLeaving(underWay ? ask : null);
  return (
    <PartyPage titleKey="games.couch.title" className="imp-page" onBack={underWay ? ask : undefined}>
      <CouchEvening onUnderWay={setUnderWay} />
      <LeaveCouch to={leaving} onStay={() => setLeaving(null)} />
    </PartyPage>
  );
}

function CouchEvening({ onUnderWay }: { onUnderWay: (underWay: boolean) => void }): React.JSX.Element {
  const t = useT();
  const { client } = useAuth();
  // a way to play or a category chosen on the start page arrives in the address
  const [params] = useSearchParams();
  const askedWay = COUCH_WAYS.find((w) => w === params.get('way')) ?? null;
  const askedCategory = params.get('category');
  const [offers, setOffers] = useState<CouchOffer[] | null>(null);
  // A read that failed is asked again on Try again; it never stands for the game not being offered.
  const [offersFailed, setOffersFailed] = useState<ApiError | null>(null);
  const [offersAsked, setOffersAsked] = useState(0);
  const [evening, setEvening] = useState<Evening | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<DealRefusal | null>(null);
  const daily = useDailyRound('impostor');
  const { started, refused } = daily;
  const [left, setLeft] = useState<CardsLeft | null>(null);
  const [take, setTake] = useState<Take | null>(null);
  // a vote taken back opens again on the voter's own screen, not on the one that asks for the phone
  const [resumed, setResumed] = useState(false);
  // Words played on this page tonight, across game changes, so the next batch excludes them.
  const tonight = useRef<string[]>([]);

  const underWay = evening !== null && evening.game.phase !== 'reveal';
  useEffect(() => onUnderWay(underWay), [onUnderWay, underWay]);

  // the moment to take a tap back: once it is over, a held tap is played and any other simply stands
  useEffect(() => {
    if (!take) return;
    const timer = window.setTimeout(() => {
      setTake(null);
      if (take.held) setEvening((e) => (e && e.game === take.before ? { ...e, game: take.after } : e));
    }, UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [take]);

  useEffect(() => {
    let alive = true;
    // both varieties in one read
    void readEveryDialect<CouchOffer, ApiError>(client, '/games/impostor/couch').then((res) => {
      if (!alive) return;
      if (res.ok) setOffers(res.data.filter((o) => Array.isArray(o?.difficulties) && o.difficulties.length > 0));
      else setOffersFailed(res.error);
    });
    return () => {
      alive = false;
    };
  }, [client, offersAsked]);

  /** An evening's cards, fetched without the words played tonight; null when they could not be. */
  const fetchDeck = useCallback(
    async (dialect: GameDialect, difficulty: GameDifficulty, category: string | null): Promise<CouchCard[] | null> => {
      setBusy(true);
      setFailed(null);
      const exclude = tonight.current.slice(-COUCH_DECK_EXCLUDE_MAX);
      const res = await client.post<CouchDeck>('/games/impostor/couch/deck', { dialect, difficulty, category, ...(exclude.length > 0 ? { exclude } : {}) });
      setBusy(false);
      if (res.ok && Array.isArray(res.data?.cards) && res.data.cards.length > 0) {
        started();
        return res.data.cards;
      }
      if (res.ok || !refused(res.error)) setFailed('games.couch.failed');
      return null;
    },
    [client, started, refused],
  );

  /** A round dealt from a card, the way the room set the game; its word is played tonight from now on. */
  function deal(dialect: GameDialect, names: readonly string[], wanted: CouchSettings, card: CouchCard): CouchState {
    tonight.current = [...tonight.current.filter((w) => w !== card.word), card.word].slice(-COUCH_DECK_EXCLUDE_MAX);
    return couchStart(dialect, names, wanted, card, freshSeed());
  }

  async function begin(names: string[], settings: CouchSettings, dialect: GameDialect, difficulty: GameDifficulty, category: string | null): Promise<void> {
    const deck = leftFits(left, dialect, difficulty, category) ? left.cards : await fetchDeck(dialect, difficulty, category);
    if (!deck) return;
    keep({ names, settings });
    setTake(null);
    setLeft(null);
    setEvening({ dialect, difficulty, category, wanted: settings, deck, at: 0, played: 1, game: deal(dialect, names, settings, deck[0]!), totals: names.map(() => 0) });
  }

  /** The round is over and the room wants another: the next card, or a fresh batch once these are played. */
  async function another(): Promise<void> {
    if (!evening) return;
    const totals = couchTotals(evening.totals, evening.game);
    let { deck, at } = evening;
    at += 1;
    if (at >= deck.length) {
      const more = await fetchDeck(evening.dialect, evening.difficulty, evening.category);
      if (!more) return;
      deck = more;
      at = 0;
    }
    setTake(null);
    setEvening({ ...evening, deck, at, played: evening.played + 1, totals, game: deal(evening.dialect, evening.game.players, evening.wanted, deck[at]!) });
  }

  if (offersFailed) {
    const again = (): void => {
      setOffersFailed(null);
      setOffersAsked((n) => n + 1);
    };
    return <ErrorState message={describeError(offersFailed, t)} onRetry={again} back={{ to: '/app/games/impostor', label: t('games.back') }} />;
  }
  if (offers === null) return <Loading />;
  if (offers.length === 0) {
    return (
      <div className="state party-not-offered">
        <ImpostorIcon size={32} />
        <p>{t('games.impostor.notOffered')}</p>
        <Link to="/app/games/impostor" className="btn btn-secondary">
          {t('games.back')}
        </Link>
      </div>
    );
  }
  if (!evening) {
    return (
      <CouchSetup offers={offers} busy={busy} failed={failed} daily={daily} left={left} askedWay={askedWay} askedCategory={askedCategory} onStart={(...args) => void begin(...args)} />
    );
  }
  /** A step of the round; with `undo`, one the room may take back for a moment (UNDO_MS), saying what was chosen. */
  const play = (game: CouchState, undo?: { said: string }): void => {
    setResumed(false);
    if (!undo || game === evening.game) {
      setTake(null);
      setEvening({ ...evening, game });
      return;
    }
    const held = showsOutcome(evening.game, game);
    setTake({ before: evening.game, after: game, held, said: undo.said, at: Date.now() });
    if (!held) setEvening({ ...evening, game });
  };
  const undo = (): void => {
    if (!take) return;
    setTake(null);
    setResumed(true);
    setEvening({ ...evening, game: take.before });
  };
  // the second vote's clock ran out: a vote already chosen, and waiting out its moment, still counts
  const secondTimeUp = (): void => {
    const base = take?.held ? take.after : evening.game;
    setTake(null);
    setEvening({ ...evening, game: couchSecondTimeUp(base) });
  };
  const game = evening.game;
  return (
    <div className="couch">
      <p className="couch-count">{t('games.couch.game', { n: evening.played })}</p>
      {/* said before any card is read: the room asked for an odd word, and this card has none */}
      {game.oddFallback && game.phase === 'deal' && (
        <p className="couch-fallback" role="status">
          {t('games.couch.oddFallback')}
        </p>
      )}
      <Round
        game={game}
        totals={evening.totals}
        busy={busy}
        failed={failed}
        ended={daily.spent && cardsLeft(evening) === null ? daily : null}
        held={take?.held ? take : null}
        resumed={resumed}
        play={play}
        onUndo={undo}
        onSecondTimeUp={secondTimeUp}
        onAnother={() => void another()}
        onChange={() => {
          setTake(null);
          setLeft(cardsLeft(evening));
          setEvening(null);
        }}
      />
      {take && !take.held && <UndoBar key={take.at} onUndo={undo} />}
    </div>
  );
}

/** The screen of the round the game is at, for whoever holds the phone. */
function Round({
  game,
  totals,
  busy,
  failed,
  ended,
  held,
  resumed,
  play,
  onUndo,
  onSecondTimeUp,
  onAnother,
  onChange,
}: {
  game: CouchState;
  totals: readonly number[];
  busy: boolean;
  failed: DealRefusal | null;
  /** the day's round, once its last card is out and no new batch can be dealt today */
  ended: DailyRound | null;
  /** a tap waiting out its moment before it is played: said in place of the choice it was made on */
  held: Take | null;
  /** a vote was just taken back: the voter's own screen opens again at once */
  resumed: boolean;
  play: (next: CouchState, undo?: { said: string }) => void;
  onUndo: () => void;
  onSecondTimeUp: () => void;
  onAnother: () => void;
  onChange: () => void;
}): React.JSX.Element {
  const t = useT();
  const reader = couchReader(game);
  const toVote = { said: t('games.couch.toVote') };
  if (game.phase === 'deal' && reader !== null) return <Deal key={reader} game={game} seat={reader} onSeen={() => play(couchSeen(game))} />;
  if (game.phase === 'clues') return <Clues game={game} onNext={() => play(couchNextClue(game))} onVote={() => play(couchToVote(game), toVote)} />;
  if (game.phase === 'talk') return <Talk game={game} onVote={() => play(couchToVote(game), toVote)} onTimeUp={() => play(couchToVote(game))} />;
  if (game.phase === 'vote' || game.phase === 'second') {
    const voter = couchVoter(game);
    const suspects = couchSuspects(game);
    const second = game.phase === 'second' ? game.second : null;
    const vote = held ? (
      <Held key={held.at} said={held.said} onUndo={onUndo} />
    ) : voter === null ? (
      <OpenVote
        names={game.players}
        suspects={suspects}
        onPoint={(seat) => play(couchPoint(game, seat), { said: seat === null ? t('games.couch.point.none') : game.players[seat]! })}
      />
    ) : (
      <SecretVote
        key={voter}
        names={game.players}
        voter={voter}
        suspects={suspects}
        done={second ? second.votes.length : game.votes.length}
        of={second ? second.voters.length : game.players.length}
        startOpen={resumed}
        onVote={(seat) =>
          play(couchCastVote(game, seat), { said: seat === null ? t('games.couch.noChoice') : t('games.impostor.vote.cast', { name: game.players[seat]! }) })
        }
      />
    );
    return second ? <SecondVote onTimeUp={onSecondTimeUp}>{vote}</SecondVote> : vote;
  }
  if (game.phase === 'guess') return <Guess game={game} onGuess={(option) => play(couchGuess(game, option))} />;
  return <CouchReveal game={game} totals={totals} busy={busy} failed={failed} ended={ended} onAnother={onAnother} onChange={onChange} />;
}
