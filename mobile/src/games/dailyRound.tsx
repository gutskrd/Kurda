/**
 * The day's round of each game on the phone (shared daily-play.ts), as the website's games/dailyRound.tsx: which are
 * played today, the line under a Start that says it uses the round, and the calm notice that stands in the Start's place
 * once it is played. A Hevalo+ member is never asked about, since nothing is counted for them.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { useNavigation } from '@react-navigation/native';
import { DAILY_PLAY_USED, isHostedGame, readDailyPlayDetails, type DailyPlayGame, type DailyPlays } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import type { ApiError } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { useCanBuy } from '../checkout/CheckoutProvider';
import { isPlusMember, plusOfferAllowed } from '../gifts/nudges';
import { formatCountdown } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { useParentalOff } from '../parental/supervision';
import { dailyPlays } from '../play/api';
import { PLUS_PAGE_OPEN } from '../plus/open';
import { heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';

/** The day's rounds as the server has them; null for a member, and until it answers. `reload` asks again. */
export function useDailyPlays(ask = true): { plays: DailyPlays | null; asking: boolean; reload: () => void } {
  const { client, user } = useAuth();
  const counted = ask && !isPlusMember(user);
  const [plays, setPlays] = useState<DailyPlays | null>(null);
  const [answered, setAnswered] = useState(false);
  // Only the last question's answer is kept, so a slow first read never undoes the one made after a start.
  const question = useRef(0);
  const reload = useCallback((): void => {
    if (!counted) return;
    const mine = ++question.current;
    void dailyPlays(client).then((res) => {
      if (mine !== question.current) return;
      setAnswered(true);
      if (res.ok) setPlays(res.data?.unlimited === false && Array.isArray(res.data.used) ? res.data : null);
    });
  }, [client, counted]);
  useEffect(() => {
    reload();
    // A phone taken up again later, on another day or after a game elsewhere, reads them again.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') reload();
    });
    return () => sub.remove();
  }, [reload]);
  return { plays: counted ? plays : null, asking: counted && !answered, reload };
}

/** One game's round, as its screen needs it. */
export interface DailyRound {
  game: DailyPlayGame | null;
  /** The rounds are still being asked for. */
  asking: boolean;
  /** Counted for this account, and still to play today. */
  unplayed: boolean;
  /** Played today: nothing new can be started or hosted until `resetsInSec` have passed. */
  spent: boolean;
  resetsInSec: number;
  /** Call once a game on one phone is dealt, which uses the round at once. */
  dealt: () => void;
  /** Whether a refused start was refused for this; the notice then says so in place of an error. */
  refused: (error: ApiError) => boolean;
}

/**
 * `game` null counts nothing: a story's game, or a lesson's exercise. With `ask` false only a refusal says the round is
 * played, for a start that may still go through when it is (a rematch, where either player's Hevalo+ covers both).
 * `over` says that the round on screen was played to the end, which is what uses it.
 */
export function useDailyRound(game: DailyPlayGame | null, { ask = true, over = false }: { ask?: boolean; over?: boolean } = {}): DailyRound {
  const { plays, asking, reload } = useDailyPlays(ask && game !== null);
  // A refusal stands even if the read failed or has not caught up with another device.
  const [refusal, setRefusal] = useState<{ game: DailyPlayGame; retryAfterSec: number } | null>(null);
  const refused = useCallback(
    (error: ApiError): boolean => {
      if (error.code !== DAILY_PLAY_USED || game === null) return false;
      setRefusal(readDailyPlayDetails(error.details) ?? { game, retryAfterSec: error.retryAfterSec ?? 0 });
      return true;
    },
    [game],
  );
  useEffect(() => {
    if (refusal === null) return;
    const timer = setTimeout(() => setRefusal(null), (refusal.retryAfterSec + 1) * 1000);
    return () => clearTimeout(timer);
  }, [refusal]);
  const refusedNow = game !== null && refusal?.game === game ? refusal : null;
  useEffect(() => {
    if (over) reload();
  }, [over, reload]);
  const spent = refusedNow !== null || (game !== null && plays !== null && (over || plays.used.includes(game)));
  return {
    game,
    asking,
    unplayed: game !== null && plays !== null && !spent,
    spent,
    resetsInSec: refusedNow?.retryAfterSec ?? plays?.resetsInSec ?? 0,
    dealt: reload,
    refused,
  };
}

/** Under a Start, for whoever's rounds are counted: that it uses today's; as a host, that the people invited join free. */
export function RoundNote({ round, hosting = false }: { round: DailyRound; hosting?: boolean }): React.JSX.Element | null {
  const { t } = useI18n();
  const { colors } = useTheme();
  if (!round.unplayed) return null;
  return (
    <Text style={[styles.note, { color: colors.textSecondary }]} maxFontSizeMultiplier={fontScaleCap.heading}>
      {t(hosting ? 'games.daily.hostUsesRound' : 'games.daily.usesRound')}
    </Text>
  );
}

/** The way to Hevalo+ from the day's rounds, shown only to a known adult whose checkout is open. */
export function PlayOnLink({ onNavigate }: { onNavigate?: () => void }): React.JSX.Element | null {
  const { t } = useI18n();
  const { user } = useAuth();
  const { colors } = useTheme();
  const navigation = useNavigation<RootNavigation>();
  const canBuy = useCanBuy('plus');
  if (!canBuy || !PLUS_PAGE_OPEN || !plusOfferAllowed(user)) return null;
  return (
    <Pressable
      onPress={() => {
        onNavigate?.();
        navigation.navigate('Plus', { from: 'games' });
      }}
      accessibilityRole="link"
      style={({ pressed }) => [styles.playOn, pressed && heldDim]}
    >
      <Text style={[styles.playOnText, { color: colors.primary }]}>{t('games.daily.plus')}</Text>
    </Pressable>
  );
}

/**
 * Today's round is played: not a fault, so it is said calmly, with when the next one comes, that a friend's game can
 * still be joined where the game has one, and the way to play on. `children` are the screen's own ways from here;
 * `onNavigate` closes a sheet the notice stands in before Hevalo+ opens.
 */
export function RoundPlayed({
  round,
  children,
  onNavigate,
  small = false,
}: {
  round: DailyRound;
  children?: ReactNode;
  onNavigate?: () => void;
  /** Without the postmark, where the notice stands in a bar pinned to the foot of the screen. */
  small?: boolean;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const onlineOff = useParentalOff('games');
  return (
    <View style={[styles.played, { backgroundColor: colors.controlTrack }]} testID="round-played">
      {small ? null : <Postmark width={72} paper={colors.controlTrack} />}
      <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.playedText, { color: colors.textPrimary }]}>
        {t('error.code.dailyPlayUsed', { duration: formatCountdown(round.resetsInSec * 1000, t) })}
      </Text>
      {round.game && isHostedGame(round.game) && !onlineOff ? (
        <Text style={[styles.note, { color: colors.textSecondary }]}>{t('games.daily.friendHosts')}</Text>
      ) : null}
      {children}
      <PlayOnLink onNavigate={onNavigate} />
    </View>
  );
}

const WAVES = 'M2 22c5-4 9-4 14 0s9 4 14 0M2 32c5-4 9-4 14 0s9 4 14 0M2 42c5-4 9-4 14 0s9 4 14 0';

/** The mark of a used stamp, as the website draws it: two rings, a tick and wavy lines, on paper of its own so it shows on a dark cover too. */
export function Postmark({ width, ink, paper, style }: {
  width: number;
  /** the stamp's own colours, where it is on one; the page's card otherwise */
  ink?: string;
  paper?: string;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  const { colors } = useTheme();
  const under = paper ?? colors.surface;
  return (
    <View pointerEvents="none" style={style} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={width} height={(width * 64) / 96} viewBox="0 0 96 64">
        <G stroke={ink ?? colors.textSecondary} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <Path d={WAVES} stroke={under} strokeWidth={7} />
          <Circle cx={64} cy={32} r={26} fill={under} />
          <Circle cx={64} cy={32} r={20.5} />
          <Path d="M54 32.5l6.5 6.5 13-14" strokeWidth={3.2} />
          <Path d={WAVES} />
        </G>
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  note: { fontSize: typography.sizes.text, lineHeight: 22, textAlign: 'center' },
  playOn: { minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', alignSelf: 'center', paddingHorizontal: spacing.sm },
  playOnText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  played: { alignSelf: 'stretch', alignItems: 'center', gap: spacing.sm, borderRadius: radii.lg, padding: spacing.md },
  playedText: { fontSize: typography.sizes.text, lineHeight: 23, fontWeight: typography.weights.semibold, textAlign: 'center' },
});
