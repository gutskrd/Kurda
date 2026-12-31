import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { useLargeText } from '../a11y/useFontScale';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { Avatar, ownAvatarUrl } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { usePop } from '../theme/animate';
import { Icon, type IconName } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';

/** A seat as the server lists it. The viewer's own comes without a picture, which their session has. */
interface Seat {
  userId: string;
  avatarUrl: string | null;
  isMe: boolean;
}

/** Looks up the picture of anyone at the table, the viewer's own from their session. */
export function useFaces(seats: readonly Seat[] | undefined): (userId: string, isMe: boolean) => string | null {
  const { user } = useAuth();
  return (userId, isMe) => (isMe ? ownAvatarUrl(user) : (seats?.find((s) => s.userId === userId)?.avatarUrl ?? null));
}

export interface Rival {
  key: string;
  name: string;
  photo: string | null;
  /** For a score to beat: its mark instead of a face, and `name` is only said; once it is beaten there is no score, and the name shows. */
  mark?: IconName;
  score: number | null;
}

/** Who plays against whom, every face with its points, which hop as they grow: two on either side of the clock, more under it, and two as well
 * where the letters are large, since a clock between them would leave the points no room. */
export function Rivals({ people, clock }: { people: readonly Rival[]; clock: ReactNode }): React.JSX.Element {
  const dir = useDirection();
  const large = useLargeText();
  const duel = people.length === 2;
  if (duel && !large) {
    return (
      <View style={[styles.duel, { flexDirection: dir.row }]}>
        <Side rival={people[0]!} />
        {clock}
        <Side rival={people[1]!} far />
      </View>
    );
  }
  return (
    <>
      <View style={styles.clock}>{clock}</View>
      <View style={[styles.row, duel && styles.apart, { flexDirection: dir.row }]}>
        {people.map((p, at) => (
          <Side key={p.key} rival={p} far={duel && at === 1} wide={duel} />
        ))}
      </View>
    </>
  );
}

function Side({ rival, far = false, wide = false }: { rival: Rival; far?: boolean; wide?: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const { digits } = useI18n();
  const dir = useDirection();
  const { scale, run } = usePop();
  const last = useRef(rival.score);
  useEffect(() => {
    if (rival.score === null ? last.current !== null : rival.score > (last.current ?? 0)) run();
    last.current = rival.score;
  }, [rival.score, run]);
  const score = rival.score === null ? null : digits(String(rival.score));
  return (
    <View accessible accessibilityLabel={rival.mark ? rival.name : `${rival.name}, ${score}`} accessibilityLiveRegion="polite" style={[styles.side, wide && styles.wide, { flexDirection: far === dir.rtl ? 'row' : 'row-reverse' }]}>
      {rival.mark ? (
        <View style={[styles.mark, { backgroundColor: colors.controlTrack }]}>
          <Icon name={rival.mark} size={26} color={colors.textPrimary} />
        </View>
      ) : (
        <Avatar name={rival.name} size={FACE} photoUrl={rival.photo} />
      )}
      <View style={[styles.words, { alignItems: far === dir.rtl ? 'flex-start' : 'flex-end' }]}>
        {rival.mark ? null : (
          <Text style={[styles.name, dir.free, { color: colors.textSecondary }]} numberOfLines={1}>
            {rival.name}
          </Text>
        )}
        <Animated.View style={{ transform: [{ scale }] }}>
          <Text style={[score === null ? styles.beaten : styles.score, { color: colors.textPrimary }]}>{score ?? rival.name}</Text>
        </Animated.View>
      </View>
    </View>
  );
}

const FACE = 48;

const styles = StyleSheet.create({
  row: { flexWrap: 'wrap', justifyContent: 'space-evenly', rowGap: spacing.sm, columnGap: spacing.md },
  apart: { justifyContent: 'space-between' },
  duel: { alignItems: 'center', gap: spacing.ms },
  clock: { flexDirection: 'row' },
  side: { alignItems: 'center', gap: spacing.sm, flexShrink: 1, maxWidth: '36%' },
  wide: { maxWidth: '46%' },
  mark: { width: FACE, height: FACE, borderRadius: FACE / 2, alignItems: 'center', justifyContent: 'center' },
  words: { flexShrink: 1, minWidth: 0 },
  name: { fontSize: typography.sizes.text },
  beaten: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  score: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold, lineHeight: 32 },
});
