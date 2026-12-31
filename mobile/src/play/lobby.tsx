import { useCallback, useEffect, useState, useRef } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { Alert } from '../theme/Alert';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import type { PlayGame } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useAuth } from '../auth/AuthContext';
import { Avatar, ownAvatarUrl } from '../profile/Avatar';
import { useRealtimeReconnect } from '../realtime/RealtimeProvider';
import { useUserEvents } from '../realtime/useUserEvents';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { useDirection } from '../reports/direction';
import { radii, spacing, typography } from '../theme/tokens';
import { useI18n } from '../i18n/I18nContext';
import { LobbyInvites } from './LobbyInvites';
import { PlayerReportButton } from '../reports/PlayerReportButton';
import { heldDim, Rise } from '../theme/MotionParts';
import { useNewest } from '../theme/useNewest';

/** How often a battle or match polls when nothing has prompted it; `play_changed` events drive the screen otherwise. */
const FALLBACK_POLL_MS = 10_000;
/** A child's profile has no live connection (api family/child-gate.ts), so its battle or match is read this often instead. */
export const CHILD_POLL_MS = 3_000;

/**
 * Keeps a game screen current: on `play_changed` (or a rematch update) for this lobby, after reconnecting, and every
 * `pollMs` in case an event was missed. Never in the background.
 */
export function useLobbyRefresh(game: PlayGame, lobbyId: string, refresh: () => void, active: boolean, pollMs = FALLBACK_POLL_MS): void {
  const ref = useRef(refresh);
  useNewest(ref, refresh);
  useUserEvents(
    useCallback(
      (ev) => {
        if ((ev.type === 'play_changed' || ev.type === 'rematch_update') && ev.game === game && ev.lobbyId === lobbyId) ref.current();
      },
      [game, lobbyId],
    ),
  );
  useRealtimeReconnect(useCallback(() => ref.current(), []));
  const [foreground, setForeground] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      setForeground(s !== 'background');
      if (s === 'active') ref.current();
    });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!active || !foreground) return;
    const id = setInterval(() => ref.current(), pollMs);
    return () => clearInterval(id);
  }, [active, foreground, pollMs]);
}

interface LobbySeat {
  seat: number;
  name: string | null;
  avatarUrl: string | null;
  isMe: boolean;
  isHost: boolean;
  gone?: boolean;
  /** Not heard from for a while; the game does not wait for them. */
  away?: boolean;
}

/**
 * A battle's or match's lobby beyond its code: who is in it (friends by name, others as "Player N"), a report flag
 * per other player, and for the host each invite's state. Inviting friends is on the code's ticket (CodeTicket
 * `LobbyShare`). With `onRemove`, the host can remove a player by seat after confirming, as a story lobby does; a
 * removed player cannot rejoin.
 */
export function LobbyPeople({
  game,
  lobbyId,
  players,
  isHost,
  hostPlays = true,
  onRemove,
}: {
  game: PlayGame;
  lobbyId: string;
  players: readonly LobbySeat[];
  isHost: boolean;
  /** False when the host only runs the game, so their row says they are not playing. */
  hostPlays?: boolean;
  /** The host's remove action, by seat; omitted, nobody is offered it. */
  onRemove?: (seat: number) => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const { user } = useAuth();
  const dir = useDirection();
  return (
    <View style={styles.wrap}>
      {players.length > 0 ? (
        <View style={[styles.players, { flexDirection: dir.row }]}>
          {players
            .filter((p) => !p.gone)
            .map((p) => {
              const name = p.isMe ? t('games.you') : (p.name ?? t('stories.player', { seat: p.seat }));
              const remove = (): void =>
                Alert.alert(t('stories.lobby.removeTitle', { name }), t('stories.lobby.removeBody'), [
                  { text: t('common.cancel'), style: 'cancel' },
                  { text: t('common.remove'), style: 'destructive', onPress: () => onRemove?.(p.seat) },
                ]);
              return (
                // Someone who comes in later rises into their place.
                <Rise key={p.seat} delay={0} style={styles.seat}>
                  <View style={p.away && styles.away}>
                    <Avatar name={p.name ?? String(p.seat)} size={FACE} photoUrl={p.isMe ? ownAvatarUrl(user) : p.avatarUrl} />
                    {p.isHost ? (
                      <View style={[styles.crown, { backgroundColor: colors.textPrimary }]}>
                        <Icon name="crown" size={16} color={colors.background} />
                      </View>
                    ) : null}
                    {onRemove && isHost && !p.isMe && !p.isHost ? (
                      <Pressable
                        onPress={remove}
                        accessibilityRole="button"
                        accessibilityLabel={t('stories.lobby.removeWho', { name })}
                        style={({ pressed }) => [styles.remove, pressed && heldDim]}
                      >
                        <View style={[styles.removeDisc, { backgroundColor: colors.textPrimary }]}>
                          <Icon name="close" size={14} color={colors.background} />
                        </View>
                      </Pressable>
                    ) : null}
                  </View>
                  <View style={[styles.named, { flexDirection: dir.row }]}>
                    <Text style={[styles.name, dir.free, { color: colors.textPrimary }]} numberOfLines={1}>
                      {name}
                    </Text>
                    {/* Anyone else in the lobby can be reported, by seat. */}
                    {!p.isMe ? (
                      <View style={styles.flag}>
                        <PlayerReportButton game={game} gameId={lobbyId} seat={p.seat} name={p.name ?? null} />
                      </View>
                    ) : null}
                  </View>
                  {(p.isHost && !hostPlays) || p.away ? (
                    <Text style={[styles.out, { color: colors.textSecondary }]}>{t(p.away ? 'stories.lobby.away' : 'play.room.notPlaying')}</Text>
                  ) : null}
                </Rise>
              );
            })}
        </View>
      ) : null}
      {/* A number in place of a name looks like a fault until it is said why. */}
      {players.some((p) => !p.isMe && !p.gone && !p.name) ? <Text style={[styles.out, { color: colors.textSecondary }]}>{t('play.lobby.names')}</Text> : null}
      {isHost ? <LobbyInvites game={game} lobbyId={lobbyId} /> : null}
    </View>
  );
}

/** A player's picture in the lobby: big, since who is there is what a lobby is about. */
const FACE = 80;

const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch', gap: spacing.md },
  players: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: spacing.sm, rowGap: spacing.sm },
  seat: { width: 112, alignItems: 'center' },
  away: { opacity: 0.5 },
  crown: { position: 'absolute', bottom: 0, right: -4, width: 28, height: 28, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  // A small mark on the face's edge in a target a finger can hit.
  remove: { position: 'absolute', top: -14, right: -18, width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  removeDisc: { width: 26, height: 26, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  named: { alignItems: 'center', justifyContent: 'center', maxWidth: 112, minHeight: MIN_TOUCH_TARGET },
  name: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  flag: { marginHorizontal: -spacing.sm },
  out: { fontSize: typography.sizes.text, textAlign: 'center' },
});
