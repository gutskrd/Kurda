import { Image, StyleSheet, View } from 'react-native';
import {
  GARDEN_KEYS,
  GARDEN_KINDS,
  GARDEN_VISITORS,
  VISITOR_BEAUTY,
  grownPictureOf,
  visitorAlbumPictureOf,
  visitorsMet,
  type GardenGoals,
  type GardenPictureName,
  type GardenThingView,
  type GardenVisitorKey,
  type KeepsakeKey,
} from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { hasPicture, pictureOf } from './GardenScene';
import { kindLabel, kindNamed, visitorLabel, visitorNamed } from './names';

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
 * What the garden is on its way to (shared `gardenGoals`): the next animal to come with the beauty it waits for, and the
 * finer look the season's gems go to. It only shows the way: nothing is paid for a goal met and nothing is lost for one
 * that waits. The next land has a card of its own.
 */
export function GoalsCard({ goals, number, onAlbum }: { goals: GardenGoals; number: (n: number) => string; onAlbum: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const look = goals.season?.goal === 'look' ? goals.season : null;
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]} testID="garden-goals">
      {goals.visitor ? (
        <>
          <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} testID="garden-goal-visitor">
            {t('garden.goals.visitor', { name: visitorLabel(t, goals.visitor.kind) })}
          </Text>
          <ProgressBar
            done={goals.visitor.beauty.done}
            of={goals.visitor.beauty.of}
            label={t('garden.goals.beauty', { done: number(goals.visitor.beauty.done), of: number(goals.visitor.beauty.of) })}
            testID="garden-goal-beauty"
          />
        </>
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
 * The garden's album: the beauty it has reached and the eight animals in the order they come, then the keepsakes, which
 * are earned and never sold. What has come shows its picture; what has not is its own shape in shadow, with what brings it.
 */
export function GardenAlbum({ beauty, things, number }: { beauty: number; things: readonly Pick<GardenThingView, 'kind'>[]; number: (n: number) => string }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const met = new Set<GardenVisitorKey>(visitorsMet(beauty));
  return (
    <View style={styles.album} testID="garden-album">
      <View style={[styles.beauty, { flexDirection: dir.row }]}>
        <Icon name="flower" size={18} color={colors.gold} />
        <Text style={[styles.title, { color: colors.textPrimary }]} testID="garden-album-beauty">
          {t('garden.album.beauty', { count: number(beauty) })}
        </Text>
      </View>
      <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
        {t('garden.album.visitors')}
      </Text>
      <View style={[styles.grid, { flexDirection: dir.row }]}>
        {GARDEN_VISITORS.map((kind) => {
          const came = met.has(kind);
          const picture = visitorAlbumPictureOf(kind);
          const waits = t('garden.album.waits', { count: number(VISITOR_BEAUTY[kind]) });
          return (
            <AlbumCell
              key={kind}
              picture={hasPicture(picture) ? picture : null}
              came={came}
              name={came ? visitorNamed(t, kind).name : t('garden.album.unmet')}
              line={came ? visitorNamed(t, kind).meaning : waits}
              label={came ? visitorLabel(t, kind) : `${t('garden.album.unmet')}. ${waits}`}
              testID={`garden-album-${kind}`}
            />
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
}: {
  picture: GardenPictureName | null;
  came: boolean;
  name: string;
  line?: string | null;
  label: string;
  testID: string;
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
  beauty: { alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  grid: { flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.sm },
  cell: { width: '48.5%', alignItems: 'center', gap: 2, padding: spacing.sm, borderRadius: radii.md },
  portrait: { width: 88, height: 88, alignItems: 'center', justifyContent: 'center' },
  portraitPicture: { width: 88, height: 88 },
  unmet: { opacity: 0.7 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  small: { fontSize: typography.sizes.text, textAlign: 'center' },
});
