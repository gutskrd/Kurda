import { StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { useNavigation } from '@react-navigation/native';
import type { RootNavigation } from '../navigation/rootStack';
import { Avatar } from './Avatar';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { radii, spacing, typography } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nContext';
import { countedWord, formatCompact } from '../i18n/format';
import { useDirection } from '../reports/direction';
import { Skeleton, SkeletonText } from '../theme/Skeleton';

/** The faces stacked in the line. */
export const PROFILE_FRIENDS_SHOWN = 3;
const FACE = 28;

/** A friend as `GET /users/:id/friends` returns one: `userId`, not `id`, as the endpoint names it. */
export interface FriendOf {
  userId: string;
  username: string;
  displayName?: string | null;
  avatarUrl?: string | null;
}

/**
 * Who this person's friends are, as one line of stacked faces with the first names; it opens the list. With nobody to
 * show, the line is left out.
 */
export function ProfileFriends({ of, friends, total }: { of: { userId: string; name: string }; friends: readonly FriendOf[]; total: number }): React.JSX.Element | null {
  const navigation = useNavigation<RootNavigation>();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();

  if (friends.length === 0) return null;
  const count = countedWord(t('nav.friends'), formatCompact(total, locale));
  const names = friends.slice(0, 2).map((f) => f.displayName || f.username).join(', ');

  return (
    <Pressable
      onPress={() => navigation.navigate('People', { ...of, list: 'friends' })}
      accessibilityRole="button"
      accessibilityLabel={`${count}, ${names}`}
      testID="profile-friends"
      style={({ pressed }) => [styles.line, { flexDirection: dir.row, opacity: pressed ? pressedDim : 1 }]}
    >
      <View style={[styles.faces, { flexDirection: dir.row }]}>
        {friends.slice(0, PROFILE_FRIENDS_SHOWN).map((f, i) => (
          <View key={f.userId} style={[styles.face, { borderColor: colors.background }, i > 0 ? (dir.row === 'row' ? styles.overlap : styles.overlapEnd) : null]}>
            <Avatar name="" size={FACE} photoUrl={f.avatarUrl} />
          </View>
        ))}
      </View>
      <View style={styles.said}>
        <Text style={[styles.count, dir.text, { color: colors.textPrimary }]} numberOfLines={1}>
          {count}
        </Text>
        <Text style={[styles.names, dir.text, { color: colors.textSecondary }]} numberOfLines={1}>
          {names}
        </Text>
      </View>
    </Pressable>
  );
}

/** The friends line while the profile loads: one face, the count and a name, in the line's own shape. */
export function ProfileFriendsSkeleton(): React.JSX.Element {
  const dir = useDirection();
  return (
    <View style={[styles.line, { flexDirection: dir.row }]}>
      <Skeleton width={FACE} height={FACE} radius={radii.pill} />
      <View style={styles.said}>
        <SkeletonText size={typography.sizes.text} width={72} />
        <SkeletonText size={typography.sizes.text} width={48} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { alignItems: 'center', gap: spacing.sm + 2, minHeight: 48 },
  faces: { flexShrink: 0 },
  // Ringed in the page's colour, so each face reads as cut out of the one under it.
  face: { borderWidth: 2, borderRadius: radii.pill },
  overlap: { marginLeft: -10 },
  overlapEnd: { marginRight: -10 },
  said: { flex: 1, minWidth: 0 },
  count: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  names: { fontSize: typography.sizes.text },
});
