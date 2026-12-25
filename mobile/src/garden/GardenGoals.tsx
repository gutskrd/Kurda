import { Image, StyleSheet, View } from 'react-native';
import {
  GARDEN_KEYS,
  GARDEN_KINDS,
  VISITOR_LIKES,
  VISITOR_TURN,
  grownPictureOf,
  likePictureOf,
  visitorAlbumPictureOf,
  type GardenGoals,
  type GardenPictureName,
  type GardenThingView,
  type GardenVisitorKey,
  type KeepsakeKey,
} from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { pictureOf } from './GardenScene';
import { kindLabel, kindNamed, likeNamed, visitorLabel, visitorNamed } from './names';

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
      <View style={[styles.bar, { backgroundColor: colors.controlTrack }]}>
        <View style={[styles.barFill, { width: `${share * 100}%`, backgroundColor: colors.success }]} />
      </View>
      <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
}

/**
 * What the garden is on its way to (shared `gardenGoals`): the next animal to come, by its shape and what it likes, and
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
          <Image source={pictureOf(visitorAlbumPictureOf(goals.visitor.kind))} style={[styles.nextShape, styles.unmet]} tintColor={colors.textSecondary} resizeMode="contain" accessibilityIgnoresInvertColors />
          <View style={styles.grow}>
            <Text style={[styles.title, dir.text, { color: colors.textPrimary }]}>{t('garden.goals.visitor', { name: visitorNamed(t, goals.visitor.kind).name })}</Text>
            <Likes kind={goals.visitor.kind} />
          </View>
          <Icon name="chevron-right" size={20} color={colors.textSecondary} style={dir.flip} />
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
const likesLine = (t: ReturnType<typeof useI18n>['t'], kind: GardenVisitorKey): string =>
  `${t('garden.animal.likes')}: ${VISITOR_LIKES[kind].map((like) => likeNamed(t, like)).map((n) => n.meaning ?? n.name).join(', ')}`;

/** What an animal likes, as small pictures in a row. */
function Likes({ kind }: { kind: GardenVisitorKey }): React.JSX.Element {
  const dir = useDirection();
  return (
    <View style={[styles.likes, { flexDirection: dir.row }]} {...decorative()}>
      {VISITOR_LIKES[kind].map((like) => (
        <Image key={like} source={pictureOf(likePictureOf(like))} style={styles.like} resizeMode="contain" accessibilityIgnoresInvertColors />
      ))}
    </View>
  );
}

/** What brings each keepsake, said plainly. */
const BROUGHT_BY: Record<KeepsakeKey, TranslationKey> = {
  flag: 'garden.keepsake.flag',
  kilim: 'garden.keepsake.kilim',
  sunStone: 'garden.keepsake.sunStone',
  awardCup: 'garden.keepsake.awardCup',
  appleCup: 'garden.keepsake.appleCup',
  fireBowl: 'garden.keepsake.fireBowl',
  kani: 'garden.keepsake.circle',
  pir: 'garden.keepsake.circle',
  colan: 'garden.keepsake.circle',
  kepir: 'garden.keepsake.circle',
  tevn: 'garden.keepsake.circle',
  kevokxane: 'garden.keepsake.circle',
  koz: 'garden.keepsake.circle',
  kela: 'garden.keepsake.circle',
};

const KEEPSAKES = GARDEN_KEYS.filter((k): k is KeepsakeKey => GARDEN_KINDS[k].family === 'keepsake');

/**
 * The garden's album: the animals in the turn they come, then the keepsakes, which are earned and never sold. What has
 * come shows its picture; what has not is its own shape in shadow, with what brings it.
 */
export function GardenAlbum({ came, things }: { came: readonly GardenVisitorKey[]; things: readonly Pick<GardenThingView, 'kind'>[] }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={styles.album} testID="garden-album">
      <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
        {t('garden.album.visitors')}
      </Text>
      <View style={[styles.grid, { flexDirection: dir.row }]}>
        {VISITOR_TURN.map((kind) => {
          const met = came.includes(kind);
          return (
            <AlbumCell
              key={kind}
              picture={visitorAlbumPictureOf(kind)}
              came={met}
              name={met ? visitorNamed(t, kind).name : t('garden.album.unmet')}
              line={met ? visitorNamed(t, kind).meaning : null}
              label={met ? visitorLabel(t, kind) : `${t('garden.album.unmet')}. ${likesLine(t, kind)}`}
              testID={`garden-album-${kind}`}
            >
              {met ? null : <Likes kind={kind} />}
            </AlbumCell>
          );
        })}
      </View>
      <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
        {t('garden.family.keepsake')}
      </Text>
      <View style={[styles.grid, { flexDirection: dir.row }]}>
        {KEEPSAKES.map((kind) => {
          const came = things.some((x) => x.kind === kind);
          const line = came ? kindNamed(t, kind).meaning : t(BROUGHT_BY[kind]);
          return (
            <AlbumCell
              key={kind}
              picture={grownPictureOf(kind)}
              came={came}
              name={kindNamed(t, kind).name}
              line={line}
              label={came ? `${kindLabel(t, kind)}. ${t('garden.keepsake.held')}` : `${kindLabel(t, kind)}. ${t(BROUGHT_BY[kind])}`}
              testID={`garden-keepsake-${kind}`}
            />
          );
        })}
      </View>
    </View>
  );
}

/** One place in the album: the picture, or its shape while it is still to come, over its name and one line. */
function AlbumCell({
  picture,
  came,
  name,
  line,
  label,
  testID,
  children,
}: {
  picture: GardenPictureName | null;
  came: boolean;
  name: string;
  line?: string | null;
  label: string;
  testID: string;
  children?: React.ReactNode;
}): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={[styles.cell, { backgroundColor: colors.controlTrack }]} accessible accessibilityLabel={label} testID={testID}>
      <View style={styles.portrait}>
        {picture ? (
          <Image
            source={pictureOf(picture)}
            style={[styles.portraitPicture, came ? null : styles.unmet]}
            tintColor={came ? undefined : colors.textSecondary}
            resizeMode="contain"
            accessibilityIgnoresInvertColors
          />
        ) : null}
      </View>
      <Text style={[styles.name, { color: came ? colors.textPrimary : colors.textSecondary }]}>{name}</Text>
      {line ? <Text style={[styles.small, { color: colors.textSecondary }]}>{line}</Text> : null}
      {children}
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
  album: { gap: spacing.md },
  grid: { flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.sm },
  cell: { width: '48.5%', alignItems: 'center', gap: 2, padding: spacing.sm, borderRadius: radii.md },
  next: { alignItems: 'center', gap: spacing.ms },
  nextShape: { width: 56, height: 56 },
  grow: { flex: 1, gap: spacing.xs },
  likes: { gap: spacing.xs },
  like: { width: 32, height: 32 },
  portrait: { width: 88, height: 88, alignItems: 'center', justifyContent: 'center' },
  portraitPicture: { width: 88, height: 88 },
  unmet: { opacity: 0.7 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  small: { fontSize: typography.sizes.text, textAlign: 'center' },
});
