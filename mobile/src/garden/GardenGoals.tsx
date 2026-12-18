import { Image, StyleSheet, View } from 'react-native';
import { GARDEN_VISITORS, VISITOR_BEAUTY, visitorAlbumPictureOf, visitorsMet, type GardenGoals, type GardenVisitorKey } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { hasPicture, pictureOf } from './GardenScene';
import { kindNamed, visitorLabel, visitorNamed } from './names';

/** The centred bar's width, short enough to read as a measure rather than a divider. */
const SHORT_BAR = 200;

/** A tick's round, a fingertip's worth smaller than the row it marks. */
const TICK = 24;

/**
 * A slim bar of progress with its words, read to a screen reader once, as the bar. `centred` puts the words above a
 * short bar in the middle, as the seed shop's first week sits under its own header.
 */
export function ProgressBar({
  done,
  of,
  label,
  centred = false,
  testID,
}: {
  done: number;
  of: number;
  label: string;
  centred?: boolean;
  testID?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const share = of > 0 ? Math.min(1, done / of) : 0;
  const words = <Text style={[styles.line, centred ? styles.centred : dir.text, { color: colors.textSecondary }]}>{label}</Text>;
  return (
    <View
      style={[styles.measure, centred && styles.middle]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: of, now: Math.min(done, of) }}
      testID={testID}
    >
      {centred ? words : null}
      <View style={[styles.bar, centred && styles.short, { backgroundColor: colors.controlTrack }]}>
        <View style={[styles.barFill, { width: `${share * 100}%`, backgroundColor: colors.success }]} />
      </View>
      {centred ? null : words}
    </View>
  );
}

/**
 * The garden's goals card (shared `gardenGoals`): today's three steps, each ticked once done; the next animal to come
 * and the beauty it waits for; and the season's long goal. It only shows the way: nothing is paid for a goal met and
 * nothing is lost for one that waits, so it never presses. The lesson step, while it waits, leads to a lesson.
 */
export function GoalsCard({
  goals,
  number,
  onLearn,
  onAlbum,
}: {
  goals: GardenGoals;
  number: (n: number) => string;
  onLearn: () => void;
  /** missing until animals come, from the visitors' day of the first week, when the card says nothing of them */
  onAlbum?: () => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const step = (done: boolean, words: string, testID: string, onPress?: () => void): React.JSX.Element => {
    const inner = (
      <>
        <View style={[styles.tick, done ? { backgroundColor: colors.success } : { borderColor: colors.separator, borderWidth: 2 }]}>
          {done ? <Icon name="check" size={14} color="#ffffff" /> : null}
        </View>
        <Text style={[styles.line, styles.grow, dir.text, { color: done ? colors.textSecondary : colors.textPrimary }]}>{words}</Text>
        {onPress ? <Icon name={dir.row === 'row-reverse' ? 'chevron-left' : 'chevron-right'} size={18} color={colors.textSecondary} /> : null}
      </>
    );
    return onPress ? (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={words}
        accessibilityState={{ checked: done }}
        style={({ pressed }) => [styles.step, { flexDirection: dir.row, opacity: pressed ? pressedDim : 1 }]}
        testID={testID}
      >
        {inner}
      </Pressable>
    ) : (
      <View style={[styles.step, { flexDirection: dir.row }]} accessible accessibilityLabel={words} accessibilityState={{ checked: done }} testID={testID}>
        {inner}
      </View>
    );
  };
  const season = goals.season;
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]} testID="garden-goals">
      <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
        {t('garden.goals.title')}
      </Text>

      <Text style={[styles.label, dir.text, { color: colors.textSecondary }]} accessibilityRole="header">
        {t('garden.goals.today')}
      </Text>
      {step(goals.today.learned, t('garden.goals.learned'), 'garden-goal-learned', goals.today.learned ? undefined : onLearn)}
      {step(goals.today.picked, t('garden.goals.picked'), 'garden-goal-picked')}
      {step(goals.today.poured, t('garden.goals.poured'), 'garden-goal-poured')}

      {onAlbum ? (
        <View style={styles.part}>
          {goals.visitor ? (
            <>
              <Text style={[styles.line, dir.text, { color: colors.textPrimary }]} testID="garden-goal-visitor">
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
            <Text style={[styles.line, dir.text, { color: colors.textPrimary }]}>{t('garden.goals.allCame')}</Text>
          )}
          <ClayButton label={t('garden.album')} size="compact" variant="outline" onPress={onAlbum} testID="garden-goals-album" />
        </View>
      ) : null}

      {season ? (
        <View style={styles.part} testID={`garden-goal-season-${season.goal}`}>
          <Text style={[styles.label, dir.text, { color: colors.textSecondary }]} accessibilityRole="header">
            {t('garden.goals.season')}
          </Text>
          {season.goal === 'land' ? (
            <>
              <Text style={[styles.line, dir.text, { color: colors.textPrimary }]}>{t('garden.goals.land')}</Text>
              <ProgressBar
                done={season.drops.done}
                of={season.drops.of}
                label={t('garden.goals.drops', { done: number(season.drops.done), of: number(season.drops.of) })}
              />
            </>
          ) : (
            <Text style={[styles.line, dir.text, { color: colors.textPrimary }]}>{t('garden.goals.look', { name: kindNamed(t, season.kind).name, level: number(season.at) })}</Text>
          )}
          <ProgressBar
            done={season.gewher.done}
            of={season.gewher.of}
            label={t('garden.goals.gems', { done: number(season.gewher.done), of: number(season.gewher.of) })}
          />
        </View>
      ) : null}
      <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{t('garden.goals.note')}</Text>
    </View>
  );
}

/**
 * The visitors' album: the garden's beauty, then all eight animals in the order they come. One that has come shows its
 * picture and name; one still to come shows as a dark shape with the beauty it waits for.
 */
export function VisitorAlbum({ beauty, number }: { beauty: number; number: (n: number) => string }): React.JSX.Element {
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
      <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{t('garden.album.sub')}</Text>
      <View style={[styles.grid, { flexDirection: dir.row }]}>
        {GARDEN_VISITORS.map((kind) => {
          const came = met.has(kind);
          const picture = visitorAlbumPictureOf(kind);
          const named = visitorNamed(t, kind);
          const waits = t('garden.album.waits', { count: number(VISITOR_BEAUTY[kind]) });
          return (
            <View
              key={kind}
              style={[styles.cell, { backgroundColor: colors.controlTrack }]}
              accessible
              accessibilityLabel={came ? visitorLabel(t, kind) : `${t('garden.album.unmet')}. ${waits}`}
              testID={`garden-album-${kind}`}
            >
              <View style={styles.portrait}>
                {hasPicture(picture) ? (
                  <Image
                    source={pictureOf(picture)}
                    style={[styles.portraitPicture, came ? null : styles.unmet]}
                    // Still to come, it is its own shape in shadow, so what it is stays a surprise.
                    tintColor={came ? undefined : colors.textSecondary}
                    resizeMode="contain"
                    accessibilityIgnoresInvertColors
                  />
                ) : null}
              </View>
              {came ? (
                <>
                  <Text style={[styles.name, { color: colors.textPrimary }]}>{named.name}</Text>
                  {named.meaning ? <Text style={[styles.small, { color: colors.textSecondary }]}>{named.meaning}</Text> : null}
                </>
              ) : (
                <>
                  <Text style={[styles.name, { color: colors.textSecondary }]}>{t('garden.album.unmet')}</Text>
                  <Text style={[styles.small, { color: colors.textSecondary }]}>{waits}</Text>
                </>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm, padding: spacing.md, borderRadius: radii.lg },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  label: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, marginTop: spacing.xs },
  line: { fontSize: typography.sizes.text },
  grow: { flex: 1 },
  part: { gap: spacing.xs, marginTop: spacing.sm, alignItems: 'stretch' },
  step: { alignItems: 'center', gap: spacing.ms, minHeight: 44 },
  tick: { width: TICK, height: TICK, borderRadius: TICK / 2, alignItems: 'center', justifyContent: 'center' },
  measure: { gap: spacing.xs },
  bar: { height: 8, borderRadius: radii.pill, overflow: 'hidden' },
  middle: { alignItems: 'center' },
  centred: { textAlign: 'center' },
  short: { width: SHORT_BAR, maxWidth: '100%' },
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
