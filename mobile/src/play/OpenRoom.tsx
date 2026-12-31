import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { MAX_INVITEES_PER_REQUEST, type GameEmblem } from '@kurda/shared';
import { describeError } from '../api/errors';
import type { ApiResult } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { GameFront } from '../games/GameFront';
import { RoundNote, RoundPlayed, type DailyRound } from '../games/dailyRound';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { showNotice } from '../theme/notice';
import { Text } from '../theme/Text';
import { TileButton } from '../theme/Tile';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
import { inviteFriends } from './api';
import { FriendPicker, togglePick, useFriendsToAsk } from './FriendPicker';
import { JoinCodeLine } from './JoinByCode';
import { useOfflineLine } from '../net/saysOffline';

/**
 * The first page of a game against friends that opens a room of its own: its one choice, who to ask, and the button that
 * opens the room. Asking nobody is fine, since the room has a code to hand out.
 */
export function OpenRoom({ kind, emblem, title, line, label, round, offered = true, open, emptyCode, onEnter, onExit, children }: {
  /** The invites' name for the game. */
  kind: Parameters<typeof inviteFriends>[1];
  emblem: GameEmblem;
  title: string;
  line: string;
  label: string;
  round: DailyRound;
  /** False where the choice made has no game yet; `children` say so. */
  offered?: boolean;
  open: () => Promise<ApiResult<{ id: string }>>;
  /** What the server answers when it has no words for the choice made. */
  emptyCode: string;
  onEnter: (id: string) => void;
  onExit: () => void;
  children?: ReactNode;
}): React.JSX.Element {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const { friends, recentIds, failed, retry } = useFriendsToAsk();
  const [asked, setAsked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useOfflineLine(error);

  const create = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    const res = await open();
    if (res.ok && asked.length > 0) {
      // The room exists whatever happens to the invites; one that did not go is said, and the room can ask again.
      const sent = await inviteFriends(client, kind, res.data.id, asked);
      if (!sent.ok) showNotice(describeError(sent.error, t));
    }
    setBusy(false);
    if (res.ok) onEnter(res.data.id);
    else if (!round.refused(res.error)) setError(res.error.code === emptyCode ? t('games.emptyPool') : describeError(res.error, t));
  };

  return (
    <GameFront
      game={emblem}
      title={title}
      line={line}
      onBack={onExit}
      testID="game-front"
      foot={
        round.spent || !offered ? null : (
          // Working: the button spins and ignores a second press, and screen readers are told what it is doing.
          <TileButton label={label} accessibilityLabel={busy ? t('games.creating') : undefined} busy={busy} onPress={() => void create()} />
        )
      }
    >
      {round.spent ? (
        <RoundPlayed round={round} />
      ) : (
        <>
          {children}
          {offered ? (
            <View style={styles.who}>
              <Text style={[styles.label, dir.text, { color: colors.textSecondary }]} accessibilityRole="header">
                {t('play.invite.friends')}
              </Text>
              <FriendPicker
                friends={friends}
                failed={failed}
                onRetry={retry}
                recentIds={recentIds}
                picked={asked}
                onToggle={(friend) => setAsked((list) => togglePick(list, friend, false, MAX_INVITEES_PER_REQUEST))}
                limit={MAX_INVITEES_PER_REQUEST}
              />
            </View>
          ) : null}
          {offered ? <RoundNote round={round} hosting /> : null}
          {error ? <Text style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}
        </>
      )}
      {/* A game somebody else made: its code opens it, whichever game it turns out to be. */}
      <JoinCodeLine />
    </GameFront>
  );
}

const styles = StyleSheet.create({
  who: { gap: spacing.sm },
  label: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  error: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
});
