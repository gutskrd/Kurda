import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useI18n } from '../../i18n/I18nContext';
import type { RootNavigation } from '../../navigation/rootStack';
import { Avatar } from '../../profile/Avatar';
import { useDirection } from '../../reports/direction';
import { useHiddenByBlock } from '../../social/blocks';
import { shownName } from '../../social/format';
import { Icon } from '../../theme/Icon';
import { heldDim } from '../../theme/MotionParts';
import { Pressable } from '../../theme/Pressable';
import { Text } from '../../theme/Text';
import { fitted, fontScaleCap, spacing, typography } from '../../theme/tokens';
import type { FeedItem } from '../types';

/** The line's height, whatever size letters are set at. */
export const REPOSTED = 24;
const FACE = 22;
/** Its words beside the name of who wrote the post. */
const SMALL = 0.82;

/**
 * Over a post that friends passed on: their faces and the name of the latest, whose profile it opens. Somebody just
 * blocked leaves it at once.
 */
export function RepostedBy({ by, ink }: { by: NonNullable<FeedItem['repostedBy']>; ink: string }): React.JSX.Element | null {
  const { t } = useI18n();
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  const blocked = useHiddenByBlock();
  const people = by.people.filter((who) => !blocked.has(who.id));
  const [first, second] = people;
  if (!first) return null;
  const count = by.count - (by.people.length - people.length);
  const name = shownName(first);
  // Several names say enough beside the glyph, and leave no room for more.
  const said = !second ? t('repost.by', { name }) : count === 2 ? t('repost.two', { name, other: shownName(second) }) : t('repost.many', { name, count: count - 1 });
  return (
    <Pressable
      onPress={() => navigation.navigate('UserProfile', { userId: first.id })}
      accessibilityRole="link"
      accessibilityLabel={second ? `${t('repost.tab')}: ${said}` : said}
      reachSize={{ height: REPOSTED }}
      testID="post-reposted-by"
      style={({ pressed }) => [styles.line, { flexDirection: dir.row, alignSelf: dir.rtl ? 'flex-end' : 'flex-start' }, pressed && heldDim]}
    >
      <Icon name="repost" size={20} color={ink} />
      <View style={[styles.faces, { flexDirection: dir.row }]}>
        {people.map((who) => (
          <Avatar key={who.id} name={shownName(who)} size={FACE} photoUrl={who.avatarUrl} />
        ))}
      </View>
      <Text maxFontSizeMultiplier={fontScaleCap.page} numberOfLines={1} style={[styles.said, dir.text, { color: ink }]}>
        {said}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  line: { height: REPOSTED, maxWidth: '100%', alignItems: 'center', gap: spacing.sm },
  faces: { gap: 3 },
  said: { flexShrink: 1, fontSize: fitted(typography.sizes.text, SMALL), lineHeight: 18, fontWeight: typography.weights.semibold },
});
