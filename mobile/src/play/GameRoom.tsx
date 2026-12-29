import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { useNavigation } from '@react-navigation/native';
import type { TranslationKey } from '../i18n/translations';
import { gameEnd, hostSitsOut, playedView, playersAt, watchesAsHost, type GameEnd, type MultiGame, type MultiResult, type MultiSeat, type MultiView } from '@kurda/shared';
import { describeError, type Translate } from '../api/errors';
import { haptic } from '../feedback/haptics';
import { leftResults, reportGameFinished } from '../feedback/gameFinished';
import { useI18n } from '../i18n/I18nContext';
import { PlayerReportButton } from '../reports/PlayerReportButton';
import { GamePage } from '../games/GamePage';
import { EmptyNote } from '../theme/EmptyState';
import { ClayButton, ErrorRetry } from '../theme/glass';
import { TileButton } from '../theme/Tile';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useGameBack } from '../navigation/hardwareBack';
import { askLeaveGame } from './backOut';
import { LobbyShare } from './CodeTicket';
import { EndCard, PlaceRow } from './EndCard';
import { InviteSheet } from './InviteSheet';
import { LobbyPeople } from './lobby';
import { useFaces } from './Rivals';
import { Avatar } from '../profile/Avatar';
import { HevaloIcon } from '../theme/HevaloIcon';
import { useQuietInvites } from './quietInvites';
import { RematchPanel } from './RematchPanel';
import { TeamPicker } from './TeamPicker';
import type { GameViewHandle } from './useGameView';
import { Verdict } from './Verdict';
import { useEndedHere } from './useEndedHere';
import { useCelebrationHold } from '../badges/BadgeCelebrationHost';
import { Loading } from '../theme/Loading';
import { SheetSlot } from '../theme/SheetSlot';

/** How a seat of a multiplayer learning game is named: "You", Hevalo, a friend's name, or "Player 3". */
export function multiSeatName(p: Pick<MultiSeat, 'seat' | 'name' | 'isMe' | 'bot'>, t: Translate): string {
  if (p.isMe) return t('games.you');
  if (p.bot) return t('play.room.hevalo');
  return p.name ?? t('stories.player', { seat: p.seat });
}

/** What every game says of a player once it is over: their score, the XP they earned if any, and the flag to report them. */
export interface ResultParts {
  score: (result: MultiResult) => string;
  xp: (result: MultiResult) => ReactNode;
  flag: (seat: number) => ReactNode;
}

interface GameRoomProps<Board> {
  game: MultiGame;
  id: string;
  room: GameViewHandle<Board>;
  /** Starts a new game of this kind (the start of this screen). */
  onNew: () => void;
  /** Opens the next game of a rematch or round. */
  onOpen: (id: string) => void;
  newLabel: string;
  /** The lobby's note on the game's settings. */
  lobbyNote?: (view: MultiView<Board>) => ReactNode;
  /** The game itself, while under way. */
  playing: (view: MultiView<Board>) => ReactNode;
  /** The game's own word on how it ended. */
  ending?: (view: MultiView<Board>) => ReactNode;
  /** What the game tells below the places, such as the words that were said. */
  after?: (view: MultiView<Board>) => ReactNode;
  /** The players on the end in the game's own rows, with what every game says of each of them; the plain list otherwise. */
  results?: (view: MultiView<Board>, of: ResultParts) => ReactNode;
  /** The headline for the viewer when the game has its own ("You caught the impostor!"); otherwise won or over by place. */
  verdict?: (view: MultiView<Board>) => { won: boolean; label: string } | null;
  /** Whether the viewer beat their own best, which is celebrated as a win is. */
  best?: (view: MultiView<Board>) => boolean;
  scoreOf: (result: MultiResult, view: MultiView<Board>) => string;
  /** The room tells a host who only runs the game that they are watching; false where the board says so itself. */
  hostNote?: boolean;
  /**
   * A child's profile at the table (read through `useGameView`'s child `base`): no code to share, names list, teams,
   * report flags, rematch or invites, only the game, Leave and the places.
   */
  child?: boolean;
}

/** How the game ended for whoever holds this phone. */
const endFor = (view: MultiView<unknown>): GameEnd => {
  const places = view.results ?? [];
  const mine = places.find((r) => r.seat === view.me?.seat);
  return gameEnd(mine?.place, places.map((r) => r.place), (mine?.score ?? 0) > 0);
};
const END_WORDS: Record<GameEnd, TranslationKey> = { won: 'games.youWon', draw: 'games.draw', over: 'play.room.over' };

/**
 * The room around any multiplayer learning game, matching web/src/play/MultiRoom.tsx: the code ticket with Invite
 * friends, players by seat with report buttons, Join, Start, and afterwards the places and Play again. The game
 * draws only its own staging.
 *
 * Places show XP only beside players who earned some, never a zero. A game against Hevalo alone earns none, and
 * its results say so.
 */
export function GameRoom<Board>({
  game,
  id,
  room,
  onNew,
  onOpen,
  newLabel,
  lobbyNote,
  playing,
  ending,
  after,
  results,
  verdict,
  best,
  scoreOf,
  hostNote = true,
  child = false,
}: GameRoomProps<Board>): React.JSX.Element {
  const { colors } = useTheme();
  const { t, digits } = useI18n();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const { load } = room;
  const view = load.state === 'ready' ? load.view : null;
  useQuietInvites(view?.status === 'active');
  // A badge waits while the end of the game is read, so it never covers the reveal.
  const [dwelt, setDwelt] = useState(false);
  const finished = view?.status === 'finished';
  const endedHere = useEndedHere(id, view?.status === 'active', finished);
  useCelebrationHold(finished && !dwelt);
  useEffect(() => {
    if (!finished) return;
    const timer = setTimeout(() => setDwelt(true), REVEAL_DWELL_MS);
    return () => clearTimeout(timer);
  }, [finished]);
  const faceOf = useFaces(view?.players);
  const navigation = useNavigation();
  // A game in play asks before Android's back leaves it and cannot be swiped away on iOS, as a battle does.
  useGameBack(
    view?.status === 'active' && view.me
      ? () =>
          askLeaveGame(t, () => {
            // The others play on without waiting for this seat's turn to run out.
            void room.act('leave');
            navigation.goBack();
          })
      : null,
  );

  // A game played to its end here counts as finished for the rating box; one opened already finished does not, nor one
  // the host only presented, whose screen is the room's.
  const played = useRef(false);
  useEffect(() => {
    if (view?.status === 'active' && view.me) played.current = true;
    if (view?.status === 'finished' && played.current) {
      played.current = false;
      const own = verdict?.(playedView(view)) ?? null;
      const end = endFor(view);
      const won = own ? own.won : end === 'won';
      if (view.hostPlays || !view.isHost) reportGameFinished({ moment: won ? 'won' : 'other' });
      AccessibilityInfo.announceForAccessibility?.(own?.label ?? t(END_WORDS[end]));
    }
  }, [view, verdict, t]);
  useEffect(() => () => leftResults(), [id]);

  async function control(path: string, body?: unknown): Promise<void> {
    setBusy(true);
    setNotice(null);
    const res = await room.act(path, body);
    setBusy(false);
    if (!res.ok) setNotice(describeError(res.error, t));
  }
  async function leave(): Promise<void> {
    await room.act('leave');
    onNew();
  }

  if (load.state === 'gone' || view?.status === 'cancelled') {
    // Not found, not allowed and removed share one message, as the server gives one answer.
    const key = load.state === 'gone' && load.why === 'started' ? 'stories.join.started' : view?.status === 'cancelled' ? 'stories.game.cancelled' : 'play.card.unavailable';
    return (
      <GamePage centred foot={<TileButton label={newLabel} onPress={onNew} />}>
        <EmptyNote scene="hen">{t(key)}</EmptyNote>
      </GamePage>
    );
  }
  if (load.state === 'error') {
    return (
      <GamePage centred>
        {/* An answer without a code never came from the game: Hevalo was out of reach, which a retry may well mend. */}
        {load.code ? <Text style={[styles.error, { color: colors.danger }]}>{t('play.card.unavailable')}</Text> : null}
        <ErrorRetry onRetry={room.refresh} />
      </GamePage>
    );
  }
  if (!view) return <Loading style={styles.loading} />;

  const name = (seat: number): string => {
    const p = view.players.find((x) => x.seat === seat);
    return p ? multiSeatName(p, t) : t('stories.player', { seat });
  };
  const present = view.players.filter((p) => !p.gone);

  if (view.status === 'lobby') {
    const enough = present.length >= view.minPlayers;
    return (
      <GamePage
        foot={
          <>
            {notice ? <Text style={[styles.error, { color: colors.danger }]}>{notice}</Text> : null}
            {view.me === null && !child ? (
              <TileButton label={t('play.room.join')} accessibilityLabel={busy ? t('games.joining') : undefined} busy={busy} onPress={() => void control('join')} />
            ) : view.isHost && enough ? (
              <TileButton
                label={t('play.room.start')}
                accessibilityLabel={busy ? t('games.starting') : undefined}
                busy={busy}
                onPress={() => {
                  haptic('tap');
                  void control('start');
                }}
              />
            ) : (
              <Text style={[styles.waiting, { color: colors.textSecondary }]}>{view.isHost ? t('play.room.waiting') : t('play.room.waitingHost')}</Text>
            )}
            {view.me !== null ? <ClayButton label={t('stories.lobby.leave')} tone="neutral" size="large" onPress={() => void leave()} /> : null}
          </>
        }
      >
        <View style={styles.card}>
          {/* The faces say who has come; whoever is not shown them reads how many. */}
          {child || view.me === null ? (
            <Text style={[styles.blurb, { color: colors.textSecondary }]}>{t('games.lobbyWaiting', { count: playersAt(view, view.players).length })}</Text>
          ) : null}
          {child ? null : view.me !== null && view.teams > 0 ? (
            <TeamPicker
              players={view.players}
              teams={view.teams}
              isHost={view.isHost}
              game={game}
              lobbyId={id}
              onTeam={(seat, team) => control('team', { seat, team })}
            />
          ) : view.me !== null ? (
            <LobbyPeople
              game={game}
              lobbyId={id}
              players={view.players.map((p) => ({ ...p, name: p.isMe ? p.name : p.bot ? t('play.room.hevalo') : p.name }))}
              isHost={view.isHost}
              hostPlays={!hostSitsOut(view)}
            />
          ) : null}
          {lobbyNote?.(view)}
        </View>
        {view.me !== null && !child ? (
          <LobbyShare
            game={game}
            lobbyId={id}
            code={view.code}
            canInvite={view.isHost && present.length < view.maxPlayers}
            mode={view.maxPlayers === 2 ? 'duo' : 'group'}
          />
        ) : null}
      </GamePage>
    );
  }

  // A host who only runs the game sees the board as someone watching it.
  const shown = playedView(view);

  if (view.status === 'active') {
    return (
      <>
        {view.canControl && !view.isHost && view.mode === 'group' ? (
          <Text style={[styles.note, { color: colors.textSecondary }]}>
            {t(view.players.some((p) => p.isHost && !p.gone) ? 'play.room.standIn' : 'play.room.standInLeft')}
          </Text>
        ) : null}
        {hostNote && watchesAsHost(view) ? <Text style={[styles.note, { color: colors.textSecondary }]}>{t('play.room.watching')}</Text> : null}
        {playing(shown)}
      </>
    );
  }

  // Finished.
  const other = view.players.find((p) => !p.isMe && !p.bot);
  const own = verdict?.(shown) ?? null;
  const end = endFor(view);
  const reportable = (seat: number): boolean => {
    const x = view.players.find((y) => y.seat === seat);
    return !child && !!x && !x.isMe && !x.bot;
  };
  const anyFlag = (view.results ?? []).some((r) => reportable(r.seat));
  const of: ResultParts = {
    score: (r) => scoreOf(r, view),
    xp: (r) =>
      r.xpAwarded ? (
        <Text style={[styles.xp, { color: colors.goldText }]} numberOfLines={1}>
          {digits(`+${r.xpAwarded}`)} XP
        </Text>
      ) : null,
    flag: (seat) =>
      reportable(seat) ? (
        <PlayerReportButton game={game} gameId={id} seat={seat} name={view.players.find((p) => p.seat === seat)?.name ?? null} />
      ) : anyFlag ? (
        // a row without a flag keeps the flag's room, so the XP stays in one column
        <View style={styles.flagRoom} />
      ) : null,
  };
  return (
    <GamePage
      foot={
        <>
          {view.me !== null && view.mode === 'group' && !child ? (
            <RematchPanel game={game} lobbyId={id} isHost={view.canControl} other={other ? name(other.seat) : t('games.opponent')} onOpen={onOpen} />
          ) : null}
          {/* Played alone or as a child, the way on is a game of one's own; after one with friends it stands behind theirs. */}
          {view.mode === 'solo' || child ? <TileButton label={newLabel} onPress={onNew} /> : <ClayButton label={newLabel} tone="neutral" size="large" onPress={onNew} />}
        </>
      }
    >
      <View style={styles.card}>
        <Verdict won={own ? own.won : end === 'won'} live={endedHere} best={best?.(shown) ?? false}>
          {own?.label ?? t(END_WORDS[end])}
        </Verdict>
        {ending?.(shown)}
        {results ? (
          <View style={styles.stretch} accessibilityLabel={t('play.room.results')}>
            {results(shown, of)}
          </View>
        ) : (
          <EndCard label={t('play.room.results')}>
            {(view.results ?? []).map((r) => {
              const p = view.players.find((x) => x.seat === r.seat);
              return (
                <PlaceRow
                  key={r.seat}
                  testID={`result-${r.seat}`}
                  place={r.place}
                  name={name(r.seat)}
                  isMe={p?.isMe ?? false}
                  face={!p || child ? null : p.bot ? <HevaloIcon size={FACE} round /> : <Avatar name={name(r.seat)} size={FACE} photoUrl={faceOf(p.userId, p.isMe)} />}
                  line={of.score(r)}
                  xp={of.xp(r)}
                  flag={of.flag(r.seat)}
                />
              );
            })}
          </EndCard>
        )}
        {after?.(shown)}
        {view.mode === 'solo' ? <Text style={[styles.note, { color: colors.textSecondary }]}>{t('games.noXpAlone')}</Text> : null}
        {view.me !== null && view.mode === 'group' && !child ? (
          <ClayButton label={t('play.rematch.inviteOthers')} icon="ticket" variant="outline" onPress={() => setInviting(true)} style={styles.stretch} />
        ) : null}
        <SheetSlot>{inviting ? <InviteSheet target={{ kind: 'new', game }} onClose={() => setInviting(false)} /> : null}</SheetSlot>
      </View>
    </GamePage>
  );
}

/** How long the end of a game is on screen before a badge may cover it. */
export const REVEAL_DWELL_MS = 6000;

const FACE = 40;

const styles = StyleSheet.create({
  card: { alignItems: 'center', gap: spacing.sm },
  stretch: { alignSelf: 'stretch', marginTop: spacing.sm },
  loading: { marginTop: spacing.xl },
  blurb: { fontSize: typography.sizes.text, textAlign: 'center', lineHeight: 21 },
  note: { fontSize: typography.sizes.text, textAlign: 'center' },
  waiting: { fontSize: typography.sizes.text, textAlign: 'center', paddingVertical: spacing.sm },
  error: { fontSize: typography.sizes.text, textAlign: 'center' },
  flagRoom: { width: MIN_TOUCH_TARGET },
  xp: { flexShrink: 0, fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
});
