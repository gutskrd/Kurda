import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import {
  COUCH_DECK_EXCLUDE_MAX,
  readEveryDialect,
  couchCastVote,
  couchGuess,
  couchHand,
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
  meaningShown,
  type CouchCard,
  type CouchDeck,
  type CouchOffer,
  type CouchSettings,
  type CouchState,
  type GameDialect,
  type GameDifficulty,
} from '@kurda/shared';
import { useScreenReader } from '../a11y/useScreenReader';
import type { ApiError } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import type { DealRefusal } from '../games/DealRefused';
import { useDailyRound, type DailyRound } from '../games/dailyRound';
import { GamePage } from '../games/GamePage';
import { useI18n } from '../i18n/I18nContext';
import { useGameBack, useHardwareBack } from '../navigation/hardwareBack';
import { askEndCouch } from '../play/backOut';
import { useRoundUnderWay } from '../play/roundUnderWay';
import { Note } from '../stories/ui';
import { EmptyNote } from '../theme/EmptyState';
import { ClayButton, ErrorRetry } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Loading } from '../theme/Loading';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { TileButton } from '../theme/Tile';
import { radii, spacing, typography } from '../theme/tokens';
import { CategoryArt, EmblemArt } from './art';
import { cardsLeft, freshSeed, leftFits, showsOutcome, UNDO_MS, writeKept, type CardsLeft, type Evening, type Take, type Said } from './couchEvening';
import { CouchReveal } from './CouchReveal';
import { CouchSetup } from './CouchSetup';
import { Clues, CouchFrameScope, CouchStep, Guess, Held, OpenVote, PassTo, Progress, SecondVote, SecretVote, Talk, UndoBar } from './CouchSteps';
import { couchStyles } from './couchStyles';
import { kurdishStyle } from './ImpostorBoard';
import { TABLE } from './table';
import { useReader } from '../games/reader';
import { useDirection } from '../reports/direction';

/**
 * Impostor on one phone, passed round a room: the phone's part in the shared rules
 * (shared/src/games/impostor/couch.ts), as the website's web/src/impostor/Couch.tsx is, played at the game's own table
 * (table.ts). Because one screen is shared by people who must not see each other's cards, a card shows only while its
 * holder presses it, a blank screen with the next name stands between players, cards are never stored, names stay on
 * this phone, and every draw uses the phone's random generator. A round earns nothing, since the phone holds every
 * card.
 *
 * An easily mistaken tap (going to the vote, each vote) can be taken back for UNDO_MS, and a tap that would reveal
 * something waits out that moment first, so an undo never shows what it took back. With two impostors, catching one
 * leads to a short second vote. A card with no second word plays one round the plain way; fresh batches skip tonight's
 * words. Every way back asks before a round under way is ended, since its cards and points are kept nowhere.
 */
export function CouchGame({ onLeave }: { onLeave: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const { client } = useAuth();
  const [offers, setOffers] = useState<CouchOffer[] | null>(null);
  // Where the game is offered could not be read: said, with Try again, rather than passing for a game offered nowhere.
  const [offersFailed, setOffersFailed] = useState(false);
  const [offersRound, setOffersRound] = useState(0);
  const [evening, setEvening] = useState<Evening | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<DealRefusal | null>(null);
  const [take, setTake] = useState<Take | null>(null);
  // A vote taken back reopens on the voter's own screen, not on the one that asks for the phone.
  const [resumed, setResumed] = useState(false);
  // The words played on this screen tonight, however often the game was changed: the next batch is dealt without them.
  const tonight = useRef<string[]>([]);
  // A batch of cards is the day's round of the game without Hevalo+, played to its last card: what is left of one goes on
  // after a change of players or rules.
  const daily = useDailyRound('impostor');
  const { dealt, refused } = daily;
  const [left, setLeft] = useState<CardsLeft | null>(null);

  /** Back to the setup, with the names and the choices still there. */
  const toSetup = (): void => {
    if (evening) setLeft(cardsLeft(evening));
    setTake(null);
    setEvening(null);
  };
  const underWay = evening !== null && evening.game.phase !== 'reveal';
  useGameBack(underWay ? () => askEndCouch(t, toSetup) : null);
  useHardwareBack(underWay ? null : onLeave);
  // An invitation's banner waits while a round is on, so it never covers a card or a vote.
  useRoundUnderWay(underWay);

  // The moment to take a tap back: once it is over, a held tap is played and any other simply stands.
  useEffect(() => {
    if (!take) return;
    const timer = setTimeout(() => {
      setTake(null);
      if (take.held) setEvening((e) => (e && e.game === take.before ? { ...e, game: take.after } : e));
    }, UNDO_MS);
    return () => clearTimeout(timer);
  }, [take]);

  useEffect(() => {
    let alive = true;
    // both varieties in one read
    void readEveryDialect<CouchOffer, ApiError>(client, '/games/impostor/couch').then((res) => {
      if (!alive) return;
      if (res.ok) setOffers(res.data.filter((o) => Array.isArray(o?.difficulties) && o.difficulties.length > 0));
      else setOffersFailed(true);
    });
    return () => {
      alive = false;
    };
  }, [client, offersRound]);

  /** An evening's cards, fetched without the words played tonight; null when they could not be. */
  const fetchDeck = useCallback(
    async (dialect: GameDialect, difficulty: GameDifficulty, category: string | null): Promise<CouchCard[] | null> => {
      setBusy(true);
      setFailed(null);
      const exclude = tonight.current.slice(-COUCH_DECK_EXCLUDE_MAX);
      const res = await client.post<CouchDeck>('/games/impostor/couch/deck', { dialect, difficulty, category, ...(exclude.length > 0 ? { exclude } : {}) });
      setBusy(false);
      if (res.ok && Array.isArray(res.data?.cards) && res.data.cards.length > 0) {
        dealt();
        return res.data.cards;
      }
      if (res.ok || !refused(res.error)) setFailed('games.couch.failed');
      return null;
    },
    [client, dealt, refused],
  );

  /** A round dealt from a card, the way the room set the game; its word is played tonight from now on. */
  function deal(dialect: GameDialect, names: readonly string[], wanted: CouchSettings, card: CouchCard): CouchState {
    tonight.current = [...tonight.current.filter((w) => w !== card.word), card.word].slice(-COUCH_DECK_EXCLUDE_MAX);
    return couchStart(dialect, names, wanted, card, freshSeed());
  }

  async function begin(names: string[], settings: CouchSettings, dialect: GameDialect, difficulty: GameDifficulty, category: string | null): Promise<void> {
    const deck = leftFits(left, dialect, difficulty, category) ? left.cards : await fetchDeck(dialect, difficulty, category);
    if (!deck) return;
    setLeft(null);
    void writeKept({ names, settings });
    haptic('tap');
    setTake(null);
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
    const retry = (): void => {
      setOffersFailed(false);
      setOffersRound((n) => n + 1);
    };
    return (
      <GamePage centred>
        <ErrorRetry message={t('games.couch.failed')} onRetry={retry} />
      </GamePage>
    );
  }
  if (offers === null) return <Loading style={styles.loading} />;
  if (offers.length === 0) {
    return (
      <GamePage centred foot={<TileButton label={t('games.solo.backToGames')} onPress={onLeave} />}>
        <EmptyNote scene="hen">{t('games.impostor.notOffered')}</EmptyNote>
      </GamePage>
    );
  }
  if (!evening) return <CouchSetup offers={offers} busy={busy} failed={failed} daily={daily} left={left} onStart={(...args) => void begin(...args)} />;
  /** A step of the round; with `undo`, one the room may take back for a moment (UNDO_MS), saying what was chosen. */
  const play = (game: CouchState, undo?: Said): void => {
    setResumed(false);
    if (!undo || game === evening.game) {
      setTake(null);
      setEvening({ ...evening, game });
      return;
    }
    const held = showsOutcome(evening.game, game);
    setTake({ before: evening.game, after: game, held, said: undo.said, seat: undo.seat, at: Date.now() });
    if (!held) setEvening({ ...evening, game });
  };
  const undo = (): void => {
    if (!take) return;
    haptic('tap');
    setTake(null);
    setResumed(true);
    setEvening({ ...evening, game: take.before });
  };
  // The second vote's clock ran out: a vote already chosen and waiting out its moment still counts.
  const secondTimeUp = (): void => {
    const base = take?.held ? take.after : evening.game;
    setTake(null);
    setEvening({ ...evening, game: couchSecondTimeUp(base) });
  };
  const game = evening.game;
  const top = (
    <>
      <View style={[styles.countPill, { backgroundColor: colors.controlTrack }]}>
        <Text style={[styles.count, { color: colors.textSecondary }]}>{t('games.couch.game', { n: evening.played })}</Text>
      </View>
      {/* Said before any card is read: the room asked for an odd word, and this card has none. */}
      {game.oddFallback && game.phase === 'deal' ? (
        <View accessibilityLiveRegion="polite">
          <Note icon="lightbulb">{t('games.couch.oddFallback')}</Note>
        </View>
      ) : null}
    </>
  );
  return (
    <CouchFrameScope value={{ top, undo: take && !take.held ? <UndoBar key={take.at} onUndo={undo} /> : null }}>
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
        onChange={toSetup}
        onLeave={onLeave}
      />
    </CouchFrameScope>
  );
}

// One round.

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
  onLeave,
}: {
  game: CouchState;
  totals: readonly number[];
  busy: boolean;
  failed: DealRefusal | null;
  /** The day's round, once its last card is out and no new batch can be dealt today. */
  ended: DailyRound | null;
  /** A tap waiting out its moment before it is played: said in place of the choice it was made on. */
  held: Take | null;
  /** A vote was just taken back: the voter's own screen opens again at once. */
  resumed: boolean;
  play: (next: CouchState, undo?: Said) => void;
  onUndo: () => void;
  onSecondTimeUp: () => void;
  onAnother: () => void;
  onChange: () => void;
  onLeave: () => void;
}): React.JSX.Element {
  const { t } = useI18n();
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
      <Held key={held.at} said={held.said} seat={held.seat} names={game.players} onUndo={onUndo} />
    ) : voter === null ? (
      <OpenVote
        names={game.players}
        suspects={suspects}
        onPoint={(seat) => play(couchPoint(game, seat), { said: seat === null ? t('games.couch.point.none') : game.players[seat]!, seat })}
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
          play(couchCastVote(game, seat), { said: seat === null ? t('games.couch.noChoice') : t('games.impostor.vote.cast', { name: game.players[seat]! }), seat })
        }
      />
    );
    return second ? <SecondVote onTimeUp={onSecondTimeUp}>{vote}</SecondVote> : vote;
  }
  if (game.phase === 'guess') return <Guess game={game} onGuess={(option) => play(couchGuess(game, option))} />;
  return <CouchReveal game={game} totals={totals} busy={busy} failed={failed} ended={ended} onAnother={onAnother} onChange={onChange} onLeave={onLeave} />;
}

function Deal({ game, seat, onSeen }: { game: CouchState; seat: number; onSeen: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const { t } = useI18n();
  const reader = useReader();
  // A screen reader's user cannot press and hold, so the card turns on a tap instead.
  const screenReader = useScreenReader();
  const name = game.players[seat]!;
  const [mine, setMine] = useState(false);
  const [shown, setShown] = useState(false);
  const [seen, setSeen] = useState(false);
  const script = kurdishStyle(game.dialect);
  const hand = couchHand(game, seat);

  // The card goes face down the moment the app is not in front: another app, the lock screen, the app switcher.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') setShown(false);
    });
    return () => sub.remove();
  }, []);

  if (!mine) return <PassTo seat={seat} name={name} above={<Progress done={game.dealt} of={game.players.length} />} onMine={() => setMine(true)} />;
  const show = (): void => {
    if (!shown) haptic('tap');
    setShown(true);
    setSeen(true);
  };
  const hide = (): void => setShown(false);
  const impostor = shown && hand.role === 'impostor';
  return (
    <CouchStep
      foot={
        <>
          <Pressable
            // The card turns the moment it is touched, with nothing scrolling under it.
            pressDelay={0}
            onPressIn={screenReader ? undefined : show}
            onPressOut={screenReader ? undefined : hide}
            // A screen reader user cannot press and hold, so a tap turns the card and another turns it back.
            onPress={screenReader ? () => (shown ? hide() : show()) : undefined}
            accessibilityRole="button"
            accessibilityLabel={t('games.couch.hold')}
            accessibilityState={{ selected: shown }}
            style={[styles.hold, { flexDirection: dir.row, backgroundColor: shown ? TABLE.go : `${TABLE.go}29`, borderColor: TABLE.go }]}
          >
            <Icon name="eye" size={22} color={shown ? TABLE.goInk : colors.accentText} />
            <Text style={[styles.holdText, { color: shown ? TABLE.goInk : colors.accentText }]}>{t('games.couch.hold')}</Text>
          </Pressable>
          <ClayButton label={t('games.couch.seen')} tone="neutral" size="large" disabled={!seen || shown} onPress={onSeen} />
        </>
      }
    >
      <Progress done={game.dealt} of={game.players.length} />
      <View style={[couchStyles.cardShadow, styles.stage]}>
        <View
          accessible
          accessibilityLabel={t('games.couch.cardOf', { name })}
          style={[styles.card, { backgroundColor: !shown ? TABLE.night : impostor ? TABLE.night : TABLE.paper }]}
        >
          {!shown ? (
            <View style={styles.cardBack}>
              <EmblemArt emblem="back" size={132} />
            </View>
          ) : (
            <>
              {hand.hint ? (
                <View style={[styles.cardTop, { flexDirection: dir.row }]}>
                  <CategoryArt category={hand.hint.category ?? 'category'} size={40} />
                  <View style={styles.cardTopText}>
                    <Text style={[couchStyles.cardLabel, { color: impostor ? TABLE.nightSoft : TABLE.paperSoft }]}>{t('games.impostor.category')}</Text>
                    <Text style={[styles.cardHint, { color: impostor ? TABLE.nightInk : TABLE.paperInk }]}>
                      <Text style={{ writingDirection: script.writingDirection }}>{hand.hint.ku}</Text>
                      <Text style={{ color: impostor ? TABLE.nightSoft : TABLE.paperSoft }}> · {meaningShown(hand.hint.meanings, reader)}</Text>
                    </Text>
                  </View>
                </View>
              ) : null}
              <View style={styles.cardMain}>
                {hand.role === 'player' ? (
                  <>
                    <EmblemArt emblem="deer" size={112} />
                    <Text style={[couchStyles.cardWord, { color: TABLE.paperInk, writingDirection: script.writingDirection }]} adjustsFontSizeToFit numberOfLines={2}>
                      {hand.word}
                    </Text>
                    <Text style={[couchStyles.cardMeaning, { color: TABLE.paperSoft }]}>{meaningShown(hand.meanings, reader)}</Text>
                  </>
                ) : (
                  <>
                    <EmblemArt emblem="wolf" size={112} />
                    <Text style={styles.impostorText}>{t('games.impostor.youAreImpostor')}</Text>
                    <Text style={[couchStyles.cardMeaning, { color: TABLE.nightSoft }]}>{t('games.impostor.blendIn')}</Text>
                  </>
                )}
              </View>
            </>
          )}
        </View>
      </View>
      <Text style={[couchStyles.note, couchStyles.center, { color: colors.textSecondary }]}>{t('games.couch.holdNote')}</Text>
    </CouchStep>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: spacing.xl },
  countPill: { alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 4, borderRadius: radii.pill },
  count: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
  stage: { flexGrow: 1, maxHeight: 460 },
  card: { flexGrow: 1, minHeight: 280, padding: spacing.md, borderRadius: radii.xl, overflow: 'hidden' },
  cardBack: { flex: 1, margin: 6, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: `${TABLE.go}8c`, borderRadius: radii.lg },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardTopText: { flex: 1, gap: 2 },
  cardMain: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
  cardHint: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  impostorText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center', color: TABLE.impostor },
  hold: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderWidth: 2,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
  },
  holdText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
});
