import { Image, StyleSheet, View } from 'react-native';
import {
  GARDEN_GOODS,
  GOOD_FROM,
  askGewher,
  buildAt,
  buildNow,
  gardenBuildOver,
  gardenBuildsLaid,
  wantHow,
  wantPictureOf,
  type GardenAsk,
  type GardenAsking,
  type GardenBuild,
  type GardenPictureName,
  type GardenThingView,
  type GardenWant,
} from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon, type IconName } from '../theme/Icon';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { ProgressBar } from './GardenGoals';
import { Keeper } from './Keeper';
import { buildNamed, wantNamed, wantsLine, type Named } from './names';
import { GARDEN_PICTURE_FILES } from './pictureFiles';

/** How large a thing he asks for is drawn on its row, a stone beside what an ask pays, a building on its card, and what stands ready there. */
const WANT = 56;
const STONE = 24;
const BUILDING = 92;
const BUILDING_ALONE = 168;
const READY = 40;
const TICK = 24;

export interface Go {
  icon: IconName;
  label: string;
  onPress: () => void;
}

/** What can be done now, as the one green button of his sheet. */
export const AsButton = ({ go }: { go: Go }): React.JSX.Element => (
  <ClayButton label={go.label} icon={go.icon} tone="primary" size="large" onPress={go.onPress} testID="garden-ask-go" />
);

/** What Hevalo or one of the animals asks for, each with its picture and, where it cannot be had yet, how it is; what answering him brings; and one button that does what can be done now. */
export function AskCard({
  ask,
  asking,
  things,
  go,
  swapping,
  number,
  onSwap,
}: {
  ask: GardenAsk;
  asking: GardenAsking;
  things: readonly GardenThingView[];
  /** what can be done for him now, or the way to it */
  go: Go;
  swapping: boolean;
  number: (n: number) => string;
  onSwap: () => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const open = ask.wants.filter((want) => !ask.given.includes(want));
  const first = wantNamed(t, open[0] ?? ask.wants[0]!);
  const pays = number(askGewher(ask));
  const stone = buildNow(asking.stones) !== null;
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]} testID="garden-ask-card">
      <Keeper who="hevalo" animal={ask.who}>
        <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} accessibilityRole="header" testID="garden-hevalo-says">
          {t('garden.ask.hello', { name: first.name })}
        </Text>
        {first.meaning ? <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{wantsLine(t, open.slice(0, 1), ask.who)}</Text> : null}
      </Keeper>
      {ask.wants.map((want, i) => (
        <Want key={`${want}-${i}`} want={want} how={wantHow({ things, asking }, ask, want)} told={ask.wants.length === 1} />
      ))}
      <View
        style={[styles.pays, { flexDirection: dir.row }]}
        accessible
        accessibilityLabel={stone ? t('garden.ask.pays', { count: pays }) : t('garden.gems', { count: pays })}
        testID="garden-ask-pays"
      >
        <Icon name="gem" size={20} grows />
        <Text style={[styles.title, { color: colors.textPrimary }]}>{pays}</Text>
        {stone ? <Image source={GARDEN_PICTURE_FILES['build-stone']} style={styles.stone} resizeMode="contain" accessibilityIgnoresInvertColors /> : null}
      </View>
      <AsButton go={go} />
      <ClayButton label={t('garden.ask.swap')} variant="outline" busy={swapping} onPress={onSwap} testID="garden-ask-swap" />
    </View>
  );
}

/** One thing he asks for. `told` when his question over it has said already what its name means. */
function Want({ want, how, told }: { want: GardenWant; how: ReturnType<typeof wantHow>; told: boolean }): React.JSX.Element {
  const { t } = useI18n();
  const wait = how === 'lesson' ? t('garden.ask.lesson') : how === 'grow' ? t('garden.ask.grow') : null;
  return <PictureRow picture={wantPictureOf(want)} named={wantNamed(t, want)} told={told} wait={wait} there={how === 'given'} testID={`garden-want-${want}`} />;
}

/** One thing on a card: its picture, its name with what it means unless that is `told` above it, what it waits for, and a tick once it is `there`. */
export function PictureRow({
  picture,
  named,
  told = false,
  wait,
  there,
  testID,
}: {
  picture: GardenPictureName;
  named: Named;
  told?: boolean;
  wait: string | null;
  there: boolean;
  testID: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const { name, meaning } = named;
  return (
    <View
      style={[styles.want, { flexDirection: dir.row }]}
      accessible
      accessibilityLabel={[name, meaning, wait].filter(Boolean).join('. ')}
      accessibilityState={{ checked: there }}
      aria-checked={there}
      testID={testID}
    >
      <View style={[styles.well, { backgroundColor: colors.surfaceRaised }]}>
        <Image source={GARDEN_PICTURE_FILES[picture]} style={styles.art} resizeMode="contain" accessibilityIgnoresInvertColors />
      </View>
      <View style={styles.grow}>
        <Text style={[styles.title, dir.text, { color: colors.textPrimary }]}>{name}</Text>
        {meaning && !told ? <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{meaning}</Text> : null}
        {wait ? <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{wait}</Text> : null}
      </View>
      {there ? (
        <View style={[styles.tick, { backgroundColor: colors.success }]}>
          <Icon name="check" size={14} color="#ffffff" />
        </View>
      ) : null}
    </View>
  );
}

/** The oven or the mill: how it stands, and then the stones still to lay, what it is making, or what lies ready there. */
export function BuildCard({
  build,
  asking,
  number,
  alone = false,
}: {
  build: GardenBuild;
  asking: GardenAsking;
  number: (n: number) => string;
  /** on a sheet of its own, whose title already names it: a larger picture stands in the middle, on the sheet itself */
  alone?: boolean;
}): React.JSX.Element | null {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const laid = gardenBuildsLaid(asking.stones).find((p) => p.place === build);
  if (!laid) return null;
  const { name, meaning } = buildNamed(t, build);
  const { laid: done, of, stands } = buildAt(build, asking.stones);
  const making = asking.making[build];
  const ready = GARDEN_GOODS.filter((good) => GOOD_FROM[good] === build && (asking.goods[good] ?? 0) > 0);
  const k = (alone ? BUILDING_ALONE : BUILDING) / Math.max(laid.box.width, laid.box.height);
  const over = gardenBuildOver(build, asking);
  // The fire stands higher than its oven, and a sheet cuts off what reaches out of its room.
  const boxes = [laid.box, ...over.map((o) => o.box)];
  const [left, top] = [Math.min(...boxes.map((b) => b.left)), Math.min(...boxes.map((b) => b.top))];
  const width = Math.max(...boxes.map((b) => b.left + b.width)) - left;
  const height = Math.max(...boxes.map((b) => b.top + b.height)) - top;
  const inside = (box: { left: number; top: number; width: number; height: number }) => ({
    position: 'absolute' as const,
    left: (box.left - left) * k,
    top: (box.top - top) * k,
    width: box.width * k,
    height: box.height * k,
  });
  const picture = (
    <View testID="garden-build-picture" style={{ width: width * k, height: height * k }} {...decorative()}>
      <Image source={GARDEN_PICTURE_FILES[laid.picture]} style={inside(laid.box)} accessibilityIgnoresInvertColors />
      {over.map((o) => (
        <Image key={o.picture} source={GARDEN_PICTURE_FILES[o.picture]} style={inside(o.box)} accessibilityIgnoresInvertColors />
      ))}
    </View>
  );
  return (
    <View style={alone ? styles.alone : [styles.card, { backgroundColor: colors.surface }]} testID={`garden-build-${build}`}>
      {alone ? (
        <View style={styles.middle}>
          {picture}
          {meaning ? <Text style={[styles.line, { color: colors.textSecondary }]}>{meaning}</Text> : null}
        </View>
      ) : (
        <View style={[styles.want, { flexDirection: dir.row }]}>
          {picture}
          <View style={styles.grow}>
            <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
              {name}
            </Text>
            {meaning ? <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{meaning}</Text> : null}
          </View>
        </View>
      )}
      {stands ? null : (
        <>
          <ProgressBar done={done} of={of} label={t('garden.build.stones', { done: number(done), of: number(of) })} testID="garden-build-stones" />
          <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{t('garden.build.sub')}</Text>
        </>
      )}
      {making ? <Ready good={making} words={t('garden.ask.lesson')} testID="garden-build-making" /> : null}
      {ready.map((good) => (
        <Ready key={good} good={good} words={`× ${number(asking.goods[good] ?? 0)}`} testID={`garden-build-ready-${good}`} />
      ))}
      {stands && !making && ready.length > 0 ? <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{t('garden.build.full')}</Text> : null}
    </View>
  );
}

/** Something the place makes: its picture, its name, and how many lie ready or when it will be. */
function Ready({ good, words, testID }: { good: GardenWant; words: string; testID: string }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const { name, meaning } = wantNamed(t, good);
  return (
    <View style={[styles.want, { flexDirection: dir.row }]} accessible accessibilityLabel={[name, meaning, words].filter(Boolean).join('. ')} testID={testID}>
      <Image source={GARDEN_PICTURE_FILES[wantPictureOf(good)]} style={styles.ready} resizeMode="contain" accessibilityIgnoresInvertColors />
      <View style={styles.grow}>
        <Text style={[styles.title, dir.text, { color: colors.textPrimary }]}>{name}</Text>
        <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{words}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.ms, padding: spacing.md, borderRadius: radii.lg },
  alone: { gap: spacing.ms, paddingBottom: spacing.sm },
  middle: { alignItems: 'center', gap: spacing.xs },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  line: { fontSize: typography.sizes.text },
  grow: { flex: 1 },
  want: { alignItems: 'center', gap: spacing.ms },
  well: { width: WANT + spacing.sm, height: WANT + spacing.sm, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  art: { width: WANT, height: WANT },
  ready: { width: READY, height: READY },
  tick: { width: TICK, height: TICK, borderRadius: TICK / 2, alignItems: 'center', justifyContent: 'center' },
  pays: { alignItems: 'center', gap: spacing.xs },
  stone: { width: STONE, height: STONE, marginHorizontal: spacing.xs },
});
