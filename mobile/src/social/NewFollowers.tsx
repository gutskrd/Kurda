import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { FollowPerson } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { formatCompact } from '../i18n/format';
import type { RootNavigation } from '../navigation/rootStack';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { shownName } from './format';

/** Who began to follow the reader since they last looked (`GET /me/followers/new`): the latest by name, and how many. */
export interface FreshFollowers {
  people: FollowPerson[];
  total: number;
}

export const NO_FOLLOWERS: FreshFollowers = { people: [], total: 0 };

const FACE = 32;

/**
 * New followers in one row, their faces first, opening your followers with the latest at the top. The same row in
 * Messages, on the Friends page and in the panel of people; nothing while there are none. `onOpen` runs before it opens.
 */
export function NewFollowersRow({ fresh, onOpen }: { fresh: FreshFollowers; onOpen?: () => void }): React.JSX.Element | null {
  const { user } = useAuth();
  const navigation = useNavigation<RootNavigation>();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  if (fresh.total === 0 || !user) return null;
  const title = `${t('follow.new')} · ${formatCompact(fresh.total, locale)}`;
  const names = fresh.people.slice(0, 3).map(shownName).join(', ');
  return (
    <PressableScale
      onPress={() => {
        onOpen?.();
        navigation.navigate('People', { userId: user.id, name: shownName(user), list: 'followers' });
      }}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${names}`}
      testID="new-followers"
      style={[styles.row, { backgroundColor: colors.surface, flexDirection: dir.row }]}
    >
      <View style={styles.faces}>
        {fresh.people.slice(0, 2).map((p, i) => (
          <View key={p.userId} style={[styles.face, i > 0 && styles.behind, { borderColor: colors.surface }]}>
            <Avatar name={shownName(p)} size={FACE} photoUrl={p.avatarUrl ?? undefined} />
          </View>
        ))}
      </View>
      <View style={styles.words}>
        <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[styles.names, dir.text, { color: colors.textSecondary }]} numberOfLines={1}>
          {names}
        </Text>
      </View>
      <Icon name="chevron-right" size={16} color={colors.textSecondary} style={dir.flip ?? undefined} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', gap: spacing.ms, borderRadius: radii.md, paddingVertical: spacing.sm + 2, paddingHorizontal: spacing.ms, minHeight: 56 },
  faces: { flexDirection: 'row', width: 52, justifyContent: 'center' },
  // Ringed in the row's colour, so each face reads as cut out of the one under it.
  face: { borderRadius: radii.pill, borderWidth: 2 },
  behind: { marginLeft: -14 },
  words: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  names: { fontSize: typography.sizes.text },
});
