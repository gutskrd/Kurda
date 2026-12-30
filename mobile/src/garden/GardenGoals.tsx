import { Image, StyleSheet, View } from 'react-native';
import { VISITOR_LIKES, likePictureOf, visitorAlbumPictureOf, type GardenGoals, type GardenVisitorKey } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { pictureOf } from './GardenScene';
import { kindNamed, likeNamed, visitorLabel, visitorNamed } from './names';

/**
 * A slim bar of progress with its words under it, read to a screen reader once, as the bar.
 */
export function ProgressBar({
  done,
  of,
  label,
  testID,
}: {
  done: number;
  of: number;
  label: string;
  testID?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const share = of > 0 ? Math.min(1, done / of) : 0;
  return (
    <View
      style={styles.measure}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: of, now: Math.min(done, of) }}
      testID={testID}
    >
      <View style={[styles.bar, { backgroundColor: colors.meterTrack }]}>
        <View style={[styles.barFill, { width: `${share * 100}%`, backgroundColor: colors.success }, dir.rtl && styles.barFillEnd]} />
      </View>
      <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
}

/**
 * What the garden is on its way to (shared `gardenGoals`): the next animal to come, by its picture and what it likes, and
 * the finer look the season's gems go to. It only shows the way: nothing is paid for a goal met and nothing is lost for
 * one that waits. The next land has a card of its own.
 */
export function GoalsCard({ goals, number, onAnimal, onAlbum }: { goals: GardenGoals; number: (n: number) => string; onAnimal: () => void; onAlbum: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const look = goals.season?.goal === 'look' ? goals.season : null;
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]} testID="garden-goals">
      {goals.visitor ? (
        <Pressable
          onPress={onAnimal}
          accessibilityRole="button"
          accessibilityLabel={`${t('garden.goals.visitor', { name: visitorLabel(t, goals.visitor.kind) })}. ${likesLine(t, goals.visitor.kind)}`}
          style={({ pressed }) => [styles.next, { flexDirection: dir.row, opacity: pressed ? pressedDim : 1 }]}
          testID="garden-goal-visitor"
        >
          <Image source={pictureOf(visitorAlbumPictureOf(goals.visitor.kind))} style={styles.nextPicture} resizeMode="contain" accessibilityIgnoresInvertColors />
          <View style={styles.grow}>
            <Text style={[styles.title, dir.text, { color: colors.textPrimary }]}>{t('garden.goals.visitor', { name: visitorNamed(t, goals.visitor.kind).name })}</Text>
            <Likes kind={goals.visitor.kind} />
          </View>
          <Icon name="chevron-right" size={20} color={colors.textSecondary} style={dir.flip} grows />
        </Pressable>
      ) : (
        <Text style={[styles.title, dir.text, { color: colors.textPrimary }]}>{t('garden.goals.allCame')}</Text>
      )}
      <ClayButton label={t('garden.album')} size="compact" variant="outline" onPress={onAlbum} testID="garden-goals-album" />
      {look ? (
        <View style={styles.part} testID="garden-goal-season-look">
          <Text style={[styles.title, dir.text, { color: colors.textPrimary }]}>{t('garden.goals.look', { name: kindNamed(t, look.kind).name })}</Text>
          <ProgressBar
            done={look.gewher.done}
            of={look.gewher.of}
            label={t('garden.goals.gems', { done: number(look.gewher.done), of: number(look.gewher.of) })}
          />
        </View>
      ) : null}
    </View>
  );
}

/** What an animal likes, said for a screen reader; the pictures say it to the eye. */
export const likesLine = (t: ReturnType<typeof useI18n>['t'], kind: GardenVisitorKey): string =>
  `${t('garden.animal.likes')}: ${VISITOR_LIKES[kind].map((like) => likeNamed(t, like)).map((n) => n.meaning ?? n.name).join(', ')}`;

/** What an animal likes, as small pictures in a row. */
export function Likes({ kind }: { kind: GardenVisitorKey }): React.JSX.Element {
  const dir = useDirection();
  return (
    <View style={[styles.likes, { flexDirection: dir.row }]} {...decorative()}>
      {VISITOR_LIKES[kind].map((like) => (
        <Image key={like} source={pictureOf(likePictureOf(like))} style={styles.like} resizeMode="contain" accessibilityIgnoresInvertColors />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm, padding: spacing.md, borderRadius: radii.lg },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  line: { fontSize: typography.sizes.text },
  part: { gap: spacing.xs, marginTop: spacing.sm, alignItems: 'stretch' },
  measure: { gap: spacing.xs },
  bar: { height: 8, borderRadius: radii.pill, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: radii.pill },
  barFillEnd: { alignSelf: 'flex-end' },
  next: { alignItems: 'center', gap: spacing.ms },
  nextPicture: { width: 56, height: 56 },
  grow: { flex: 1, gap: spacing.xs },
  likes: { gap: spacing.xs },
  like: { width: 32, height: 32 },
});
