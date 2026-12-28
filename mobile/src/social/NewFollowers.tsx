import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { FollowPerson } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { countedWord, formatCompact } from '../i18n/format';
import type { RootNavigation } from '../navigation/rootStack';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { shownName } from './format';

interface Some {
  people: FollowPerson[];
  total: number;
}

/**
 * Who began to follow the reader since they last looked, and who asked to follow their private account
 * (`GET /me/followers/new`): the latest by name, and how many.
 */
export interface FreshFollowers extends Some {
  asked?: Some;
}

export const NO_FOLLOWERS: FreshFollowers = { people: [], total: 0 };

const FACE = 32;

/**
 * Whoever asked to follow a private account, and under them the new followers, each in one row with their faces first,
 * opening the requests or your followers. The same rows in Messages, on the Friends page and in the panel of people;
 * nothing while there are none. `onOpen` runs before a row opens.
 */
export function NewFollowersRow({ fresh, onOpen }: { fresh: FreshFollowers; onOpen?: () => void }): React.JSX.Element | null {
  const { user } = useAuth();
  const navigation = useNavigation<RootNavigation>();
  const { t } = useI18n();
  if (!user) return null;
  const { asked } = fresh;
  const rows = [
    asked && asked.total > 0 ? (
      <PeopleLine
        key="asked"
        word={t('follow.requests')}
        some={asked}
        testID="follow-requests-row"
        onPress={() => {
          onOpen?.();
          navigation.navigate('FollowRequests');
        }}
      />
    ) : null,
    fresh.total > 0 ? (
      <PeopleLine
        key="new"
        word={t('follow.new')}
        some={fresh}
        testID="new-followers"
        onPress={() => {
          onOpen?.();
          navigation.navigate('People', { userId: user.id, name: shownName(user), list: 'followers' });
        }}
      />
    ) : null,
  ].filter(Boolean);
  return rows.length > 1 ? <View style={styles.rows}>{rows}</View> : ((rows[0] ?? null) as React.JSX.Element | null);
}

/** A few faces, what they are and how many, and their names. */
function PeopleLine({ word, some, testID, onPress }: { word: string; some: Some; testID: string; onPress: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { locale } = useI18n();
  const dir = useDirection();
  const title = countedWord(word, formatCompact(some.total, locale));
  const names = some.people.slice(0, 3).map(shownName).join(', ');
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${names}`}
      testID={testID}
      style={[styles.row, { backgroundColor: colors.surface, flexDirection: dir.row }]}
    >
      <View style={styles.faces}>
        {some.people.slice(0, 2).map((p, i) => (
          <View key={p.userId} style={[styles.face, i > 0 && styles.behind, { borderColor: colors.surface }]}>
            <Avatar name={shownName(p)} size={FACE} photoUrl={p.avatarUrl ?? undefined} />
          </View>
        ))}
      </View>
      <View style={styles.words}>
        <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} numberOfLines={2}>
          {title}
        </Text>
        <Text style={[styles.names, dir.free, { color: colors.textSecondary }]} numberOfLines={1}>
          {names}
        </Text>
      </View>
      <Icon name="chevron-right" size={16} color={colors.textSecondary} style={dir.flip ?? undefined} grows />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  rows: { gap: spacing.sm },
  row: { alignItems: 'center', gap: spacing.ms, borderRadius: radii.md, paddingVertical: spacing.sm + 2, paddingHorizontal: spacing.ms, minHeight: 56 },
  faces: { flexDirection: 'row', width: 52, justifyContent: 'center' },
  // Ringed in the row's colour, so each face reads as cut out of the one under it.
  face: { borderRadius: radii.pill, borderWidth: 2 },
  behind: { marginLeft: -14 },
  words: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  names: { fontSize: typography.sizes.text },
});
