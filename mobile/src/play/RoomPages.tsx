import { useState, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { haptic } from '../feedback/haptics';
import { GamePage } from '../games/GamePage';
import { useI18n } from '../i18n/I18nContext';
import { Avatar } from '../profile/Avatar';
import { PlayerReportButton } from '../reports/PlayerReportButton';
import { EmptyNote } from '../theme/EmptyState';
import { Loading } from '../theme/Loading';
import { ClayButton, ErrorRetry } from '../theme/glass';
import { SheetSlot } from '../theme/SheetSlot';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { TileButton } from '../theme/Tile';
import { spacing, typography } from '../theme/tokens';
import { LobbyShare } from './CodeTicket';
import { EndCard, PlaceRow } from './EndCard';
import { InviteSheet } from './InviteSheet';
import { LobbyPeople } from './lobby';
import { RematchPanel } from './RematchPanel';

/**
 * The pages Peyvok Battle and Rhyme Match share around the play itself: the room before the start, the places after the
 * end, and a room that is not there. What is told stands above, what is pressed at the foot.
 */

type RoomGame = 'wordle-battle' | 'rhyme-match';
type LobbyPlayers = Parameters<typeof LobbyPeople>[0]['players'];

/** The room before the start: its code and who is in it, and the way in, on or out. */
export function RoomLobby({ game, id, code, inside, isHost, count, maxPlayers, players, child, notice, busy, joinLabel, startLabel, onJoin, onStart, onRemove, onLeave }: {
  game: RoomGame;
  id: string;
  code: string | null | undefined;
  /** The viewer has a seat. */
  inside: boolean;
  isHost: boolean;
  count: number;
  maxPlayers: number;
  players: LobbyPlayers;
  /** A child's profile sees no code to share and no names. */
  child: boolean;
  notice: string | null;
  busy: boolean;
  joinLabel: string;
  startLabel: string;
  onJoin: () => void;
  onStart: () => void;
  onRemove: (seat: number) => void;
  onLeave: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <GamePage
      foot={
        <>
          {notice ? <Text style={[styles.error, { color: colors.danger }]}>{notice}</Text> : null}
          {!inside ? (
            <TileButton label={joinLabel} accessibilityLabel={busy ? t('games.joining') : undefined} busy={busy} onPress={onJoin} />
          ) : isHost && count >= 2 ? (
            <TileButton
              label={startLabel}
              accessibilityLabel={busy ? t('games.starting') : undefined}
              busy={busy}
              onPress={() => {
                haptic('tap');
                onStart();
              }}
            />
          ) : (
            <Text style={[styles.waiting, { color: colors.textSecondary }]}>{isHost ? t('games.waitingForPlayer') : t('games.waitingForHost')}</Text>
          )}
          {inside ? <ClayButton label={isHost ? t('stories.lobby.cancelGame') : t('stories.lobby.leave')} tone="neutral" size="large" onPress={onLeave} /> : null}
        </>
      }
    >
      {inside && !child ? (
        <>
          <LobbyPeople game={game} lobbyId={id} players={players} isHost={isHost} onRemove={isHost ? onRemove : undefined} />
          <LobbyShare game={game} lobbyId={id} code={code} canInvite={isHost && count < maxPlayers} mode={maxPlayers === 2 ? 'duo' : 'group'} />
        </>
      ) : (
        <Text style={[styles.line, { color: colors.textSecondary }]}>{t('games.lobbyWaiting', { count })}</Text>
      )}
    </GamePage>
  );
}

/** One player's row on the places: how they did, in a line of their own under the name. */
export interface RoomPlace {
  userId: string;
  rank: number;
  /** What the row calls them, and their name when the viewer may see it, which is what a report carries. */
  shown: string;
  name: string | null;
  photo: string | null;
  isMe: boolean;
  seat?: number;
  line: string;
  xp: number | null;
}

/** The end: the headline, the places, and another game with the same people. */
export function RoomOver({ game, id, isHost, child, headline, places, failed, onRetry, other, newLabel, onNew, onOpen, children, after }: {
  game: RoomGame;
  id: string;
  isHost: boolean;
  child: boolean;
  headline: ReactNode;
  /** Null while the results are read. */
  places: readonly RoomPlace[] | null;
  failed: boolean;
  onRetry: () => void;
  /** The other player's name, for a rematch of two. */
  other: string;
  newLabel: string;
  onNew: () => void;
  onOpen: (id: string) => void;
  /** What the game itself tells once it is over, above the places and `after` them. */
  children?: ReactNode;
  after?: ReactNode;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, digits } = useI18n();
  const [inviting, setInviting] = useState(false);
  return (
    <GamePage
      foot={
        child ? (
          <TileButton label={newLabel} onPress={onNew} />
        ) : (
          <>
            {/* Play again with the same people: a rematch for two, the host's next round for more. */}
            <RematchPanel game={game} lobbyId={id} isHost={isHost} other={other} onOpen={onOpen} />
            <ClayButton label={newLabel} tone="neutral" size="large" onPress={onNew} />
          </>
        )
      }
    >
      {headline}
      {places ? (
        <>
          {children}
          <EndCard label={t('play.room.results')}>
            {places.map((r) => (
              <PlaceRow
                key={r.userId}
                place={r.rank}
                name={r.shown}
                isMe={r.isMe}
                face={<Avatar name={r.shown} size={40} photoUrl={r.photo} />}
                line={r.line}
                xp={r.xp ? <Text style={[styles.xp, { color: colors.goldText }]}>{digits(`+${r.xp}`)} XP</Text> : null}
                // Anyone else in the game can be reported, by seat.
                flag={!r.isMe && r.seat !== undefined && !child ? <PlayerReportButton game={game} gameId={id} seat={r.seat} name={r.name} /> : null}
              />
            ))}
          </EndCard>
          {after}
        </>
      ) : failed ? (
        <ErrorRetry onRetry={onRetry} />
      ) : (
        <Loading />
      )}
      {child ? null : <ClayButton label={t('play.rematch.inviteOthers')} icon="ticket" variant="outline" onPress={() => setInviting(true)} />}
      <SheetSlot>{inviting ? <InviteSheet target={{ kind: 'new', game }} onClose={() => setInviting(false)} /> : null}</SheetSlot>
    </GamePage>
  );
}

/** A room called off by its host, or gone for this viewer, with a new one a tap away. */
export function RoomGone({ gone, newLabel, onNew }: { gone: boolean; newLabel: string; onNew: () => void }): React.JSX.Element {
  const { t } = useI18n();
  return (
    <GamePage centred foot={<TileButton label={newLabel} onPress={onNew} />}>
      <EmptyNote scene="hen">{t(gone ? 'stories.game.unavailable' : 'stories.game.cancelled')}</EmptyNote>
    </GamePage>
  );
}

/** A room that could not be read, and why. */
export function RoomFailed({ message, onRetry }: { message: string; onRetry: () => void }): React.JSX.Element {
  return (
    <GamePage centred>
      <ErrorRetry message={message} onRetry={onRetry} />
    </GamePage>
  );
}

const styles = StyleSheet.create({
  line: { fontSize: typography.sizes.text, lineHeight: 23, textAlign: 'center' },
  error: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
  waiting: { fontSize: typography.sizes.text, textAlign: 'center', paddingVertical: spacing.sm },
  xp: { flexShrink: 0, fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
});
