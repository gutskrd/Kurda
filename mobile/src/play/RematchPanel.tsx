import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { dailyPlayOf, type PlayGame, type RematchState } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { RoundPlayed, useDailyRound } from '../games/dailyRound';
import { describeError } from '../api/errors';
import { useRealtimeReconnect } from '../realtime/RealtimeProvider';
import { useUserEvents } from '../realtime/useUserEvents';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
import { useI18n } from '../i18n/I18nContext';
import { declineRematch, offerRematch, rematchState } from './api';
import { Ticket } from './Ticket';

/**
 * The panel's state, from the server's RematchState (contract §B1 "Play again"). With two players each asks, and the
 * second "Rematch" starts the next game at once; with more, the host opens the next round and others join it with
 * one tap. Nobody is put in a game they did not choose.
 */
type RematchView =
  | { kind: 'pair-offer' }
  | { kind: 'pair-waiting' }
  | { kind: 'pair-asked' }
  | { kind: 'pair-declined' }
  | { kind: 'round-open' }
  | { kind: 'round-join'; lobbyId: string }
  | { kind: 'round-wait' }
  | { kind: 'next'; lobbyId: string };

/**
 * `isHost` matters only for a round: once the host has opened it, the server stops offering `canOpenRound` and the
 * round looks to them as it does to a guest. The host goes to it; a guest is asked whether to join.
 */
export function rematchView(state: RematchState, isHost = false): RematchView {
  if (state.kind === 'pair') {
    if (state.nextLobbyId) return { kind: 'next', lobbyId: state.nextLobbyId };
    if (state.otherDeclined) return { kind: 'pair-declined' };
    if (state.offeredByOther && !state.offeredByMe) return { kind: 'pair-asked' };
    if (state.offeredByMe) return { kind: 'pair-waiting' };
    return { kind: 'pair-offer' };
  }
  if (state.canOpenRound) return state.nextLobbyId ? { kind: 'next', lobbyId: state.nextLobbyId } : { kind: 'round-open' };
  if (!state.nextLobbyId) return { kind: 'round-wait' };
  return isHost ? { kind: 'next', lobbyId: state.nextLobbyId } : { kind: 'round-join', lobbyId: state.nextLobbyId };
}

/**
 * "Play again" on any online game's results. `other` is the other player's name as the game shows it. A pair game
 * both asked for opens at once; a host's new round opens for the host and the others choose to join. Leaving the
 * results withdraws a standing offer. Offers are tickets (Ticket.tsx): yours waits in outline with a passing shine,
 * and one held out to you is filled in the game's colour. Hosting again uses the day's round without Hevalo+
 * (games/dailyRound.tsx): once it is played, when the next one comes stands in place of the host's "Play again"; a pair
 * is told only when refused, since either player's Hevalo+ covers both.
 */
export function RematchPanel({
  game,
  lobbyId,
  other,
  isHost = false,
  onOpen,
  onInviteOthers,
}: {
  game: PlayGame;
  lobbyId: string;
  other: string;
  /** This viewer hosts the finished game, which decides who opens a round and who joins. */
  isHost?: boolean;
  /** Goes to the next game, which exists and this player is in or may join. */
  onOpen: (nextLobbyId: string) => void;
  /** "Invite someone else": the invite sheet for this game. */
  onInviteOthers?: () => void;
}): React.JSX.Element | null {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const [state, setState] = useState<RematchState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const opened = useRef<string | null>(null);
  const offered = useRef(false);

  const load = useCallback(() => {
    void rematchState(client, game, lobbyId).then((res) => {
      if (res.ok) setState(res.data);
    });
  }, [client, game, lobbyId]);

  useEffect(load, [load]);
  useRealtimeReconnect(load);
  useUserEvents(
    useCallback(
      (ev) => {
        if ((ev.type === 'rematch_update' || ev.type === 'play_changed') && ev.game === game && ev.lobbyId === lobbyId) load();
      },
      [load, game, lobbyId],
    ),
  );

  // This viewer opened the round themselves (the screen may not know it hosts).
  const [openedRound, setOpenedRound] = useState(false);
  const view = state ? rematchView(state, isHost || openedRound) : null;
  const round = useDailyRound(dailyPlayOf(game), { ask: view?.kind === 'round-open' });

  // Both asked (or the host opened the round), so go to the next game, but only if it happens while this screen is
  // up: returning to these results later shows a button instead of bouncing forward.
  const firstSeen = useRef(true);
  useEffect(() => {
    if (!view) return;
    const first = firstSeen.current;
    firstSeen.current = false;
    if (view.kind !== 'next' || opened.current === view.lobbyId) return;
    opened.current = view.lobbyId;
    if (!first) onOpen(view.lobbyId);
  }, [view, onOpen]);

  // An offer stands while both are on the results; leaving withdraws it.
  useEffect(() => {
    offered.current = state?.kind === 'pair' && state.offeredByMe && !state.nextLobbyId;
  }, [state]);
  useEffect(
    () => () => {
      if (offered.current) void declineRematch(client, game, lobbyId);
    },
    [client, game, lobbyId],
  );

  const run = async (work: () => ReturnType<typeof offerRematch>): Promise<void> => {
    setBusy(true);
    setError(null);
    const res = await work();
    setBusy(false);
    if (res.ok) setState(res.data);
    // An offer held out to this player stays to be answered, so its refusal is said beside it.
    else if (view?.kind === 'pair-asked' || !round.refused(res.error)) setError(describeError(res.error, t));
  };

  // The host's "Play again" in a round game: the new lobby is theirs, so they go straight to it.
  const openRound = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    const res = await offerRematch(client, game, lobbyId);
    setBusy(false);
    if (!res.ok) {
      if (!round.refused(res.error)) setError(describeError(res.error, t));
      return;
    }
    setOpenedRound(true);
    setState(res.data);
    const next = res.data.nextLobbyId;
    if (next && opened.current !== next) {
      opened.current = next;
      onOpen(next);
    }
  };

  if (!view) return null;

  const line = (text: string) => (
    <Text style={[styles.line, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
      {text}
    </Text>
  );

  // An offer as a ticket: yours, waiting, or one held out to you.
  const offerTicket = (text: string, waiting: boolean) => (
    <Ticket
      tone={game}
      size="mini"
      outlined={waiting}
      shimmer={waiting}
      stub={(ink) => <Icon name="repost" size={18} color={ink.ink} />}
      bodyStyle={styles.offer}
    >
      <Text style={[styles.offerText, dir.text, { color: colors.textPrimary }]} accessibilityLiveRegion="polite">
        {text}
      </Text>
    </Ticket>
  );

  const series = state?.series;
  return (
    <View style={styles.wrap}>
      {/* The running score, once there has been a rematch. */}
      {series && series.me + series.other + series.draws >= 2 ? (
        <View accessible accessibilityLabel={t('play.rematch.seriesLabel', { me: series.me, other: series.other, name: other })}>
          <Text style={[styles.series, { color: colors.textPrimary }]}>{t('play.rematch.series', { me: series.me, other: series.other })}</Text>
          <Text style={[styles.line, { color: colors.textSecondary }]}>{t('play.rematch.seriesLabel', { me: series.me, other: series.other, name: other })}</Text>
        </View>
      ) : null}
      {round.spent && (view.kind === 'pair-offer' || view.kind === 'round-open') ? <RoundPlayed round={round} /> : null}
      {view.kind === 'pair-offer' && !round.spent ? (
        <ClayButton label={t('play.rematch.offer')} icon="repost" tone="primary" size="large" busy={busy} onPress={() => void run(() => offerRematch(client, game, lobbyId))} />
      ) : null}
      {view.kind === 'pair-waiting' ? (
        <>
          {offerTicket(t('play.rematch.waiting', { name: other }), true)}
          <ClayButton label={t('play.rematch.withdraw')} variant="outline" busy={busy} onPress={() => void run(() => declineRematch(client, game, lobbyId))} />
        </>
      ) : null}
      {view.kind === 'pair-asked' ? (
        <>
          {offerTicket(t('play.rematch.asked', { name: other }), false)}
          <View style={[styles.row, { flexDirection: dir.row }]}>
            <ClayButton label={t('play.rematch.accept')} tone="primary" busy={busy} onPress={() => void run(() => offerRematch(client, game, lobbyId))} style={styles.grow} />
            <ClayButton label={t('play.rematch.noThanks')} busy={busy} onPress={() => void run(() => declineRematch(client, game, lobbyId))} style={styles.grow} />
          </View>
        </>
      ) : null}
      {view.kind === 'pair-declined' ? line(t('play.rematch.declined', { name: other })) : null}
      {view.kind === 'round-open' && !round.spent ? (
        <ClayButton label={t('play.rematch.newRound')} icon="repost" tone="primary" size="large" busy={busy} onPress={() => void openRound()} />
      ) : null}
      {view.kind === 'round-join' ? (
        <>
          {line(t('play.rematch.roundOpen'))}
          <ClayButton label={t('play.rematch.joinRound')} tone="primary" size="large" onPress={() => onOpen(view.lobbyId)} />
        </>
      ) : null}
      {view.kind === 'round-wait' ? line(t('play.rematch.hostMayStart')) : null}
      {view.kind === 'next' ? (
        <ClayButton label={t('play.rematch.openNext')} tone="primary" size="large" onPress={() => onOpen(view.lobbyId)} />
      ) : null}
      {onInviteOthers ? <ClayButton label={t('play.rematch.inviteOthers')} icon="ticket" variant="outline" onPress={onInviteOthers} /> : null}
      {error ? <Text style={[styles.line, { color: colors.danger }]}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm, alignSelf: 'stretch' },
  row: { gap: spacing.sm },
  offer: { justifyContent: 'center', minHeight: 48 },
  offerText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  grow: { flex: 1 },
  line: { fontSize: typography.sizes.text, textAlign: 'center' },
  series: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold, textAlign: 'center' },
});
