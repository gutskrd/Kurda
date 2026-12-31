import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop, SvgXml } from 'react-native-svg';
import { useNavigation } from '@react-navigation/native';
import { PODIUM_CROWN_BOX, PODIUM_LAUREL_BOX, podiumCrownSvg, podiumLaurelSvg } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../i18n/format';
import type { RootNavigation } from '../navigation/rootStack';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { display } from '../theme/fonts';
import { Icon } from '../theme/Icon';
import { Rise, heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { usePageWidth } from '../theme/pageWidth';
import { Skeleton, SkeletonText } from '../theme/Skeleton';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';
import { OnStage } from './Stage';
import { useStandingLabel } from './StandingRow';
import { PODIUM, standingXp, type Standing } from './standing';
import { openPerson } from '../social/openPerson';

/**
 * The first three on their steps, the first in the middle and highest under a crown, at the foot of the stage. A step is
 * as high as its place, so a shared place stands level. With fewer than three people a step waits empty.
 */
export function Podium({ people, loading, entering }: { people: readonly Standing[]; loading: boolean; entering: (index: number) => number | null }): React.JSX.Element {
  const dir = useDirection();
  const width = (usePageWidth() || 360) - 2 * layout.gutter;
  const beside = Math.floor(width * 0.32);
  // Second, first, third across, from the side reading starts on.
  const across = [1, 0, 2];
  return (
    <View style={[styles.podium, { flexDirection: dir.row }]} testID="rankings-podium">
      {across.map((i, at) => {
        const person = people[i] ?? null;
        const first = i === 0;
        return (
          <View key={i} style={{ width: first ? width - 2 * beside : beside }}>
            <OnStage>
              {loading ? <SeatSkeleton first={first} /> : person ? (
                <Rise key={person.key} delay={entering(i)}>
                  <Person person={person} first={first} />
                </Rise>
              ) : (
                <EmptySeat first={first} />
              )}
            </OnStage>
            <Step place={person?.rank ?? i + 1} width={first ? width - 2 * beside : beside} cut={first ? 'both' : at === 0 ? 'start' : 'end'} />
          </View>
        );
      })}
    </View>
  );
}

const FACE = { first: 78, beside: 58 } as const;

function Person({ person, first }: { person: Standing; first: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  const label = useStandingLabel()(person);
  const size = first ? FACE.first : FACE.beside;
  const leads = person.rank === 1;
  const body = (
    <>
      {leads ? <Crown /> : null}
      <View style={[styles.ring, { width: size + 6, height: size + 6, borderColor: leads ? colors.gold : person.self ? colors.textPrimary : 'transparent' }]}>
        {person.name ? <Avatar name={person.name} size={size} photoUrl={person.avatarUrl} /> : <Nobody size={size} />}
      </View>
      <Text style={[dir.free, styles.name, person.self && styles.self, { color: colors.textPrimary }]} numberOfLines={1} maxFontSizeMultiplier={fontScaleCap.heading}>
        {person.self ? t('games.you') : (person.name ?? t('leagues.unnamed'))}
      </Text>
      <View style={[styles.xp, { flexDirection: dir.row }]}>
        <Text style={[styles.xpText, { color: colors.textPrimary }]} maxFontSizeMultiplier={fontScaleCap.heading}>
          {standingXp(person.xp, locale)}
        </Text>
        <Icon name="bolt-fill" size={16} color={colors.gold} />
      </View>
    </>
  );
  const userId = person.userId;
  if (person.self || !userId) {
    return (
      <View accessible accessibilityLabel={label} style={styles.person}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      onPress={() => openPerson(navigation, userId, { displayName: person.name, avatarUrl: person.avatarUrl })}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.person, pressed && heldDim]}
    >
      {body}
    </Pressable>
  );
}

const CROWN = 38;

function Crown(): React.JSX.Element {
  return (
    <View style={styles.crown} pointerEvents="none" {...decorative()}>
      <SvgXml xml={podiumCrownSvg(CROWN)} width={CROWN} height={(CROWN * PODIUM_CROWN_BOX.height) / PODIUM_CROWN_BOX.width} />
    </View>
  );
}

/** Somebody the reader may not be shown by name, or a step nobody stands on yet: a quiet face rather than anyone's picture. */
function Nobody({ size }: { size: number }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={[styles.nobody, { width: size, height: size, backgroundColor: colors.controlTrack }]}>
      <Icon name="person" size={Math.round(size * 0.46)} color={colors.lockedMark} />
    </View>
  );
}

function EmptySeat({ first }: { first: boolean }): React.JSX.Element {
  return (
    <View style={styles.person} {...decorative()}>
      <Nobody size={first ? FACE.first : FACE.beside} />
      <View style={styles.emptyWords} />
    </View>
  );
}

function SeatSkeleton({ first }: { first: boolean }): React.JSX.Element {
  const size = first ? FACE.first : FACE.beside;
  return (
    <View style={styles.person} {...decorative()}>
      <Skeleton width={size} height={size} radius={radii.pill} />
      <SkeletonText size={typography.sizes.text} width={first ? 88 : 68} align="center" style={styles.skeletonName} />
      <SkeletonText size={typography.sizes.text} width={48} align="center" />
    </View>
  );
}

/** How high each place's step stands, and how deep its top is seen from above. */
const STEP = [108, 82, 66] as const;
const TOP = 16;
/** How far a step's far edge draws in from its near one. */
const DEPTH = 14;

/** The metals of the three places, one set for each page: bright on the night's steps, deep enough to read on the day's. */
const METAL = { light: ['#96650A', '#5C6F79', '#99552B'], dark: ['#F5C042', '#C3CED3', '#E0A070'] } as const;

/** One step: its lit top, its front running out into the page, and its place, the first's between laurel. */
function Step({ place, width, cut }: { place: number; width: number; cut: 'both' | 'start' | 'end' }): React.JSX.Element {
  const { colors, scheme } = useTheme();
  const { locale } = useI18n();
  const dir = useDirection();
  const at = Math.min(place, PODIUM) - 1;
  const height = STEP[at]!;
  const metal = METAL[scheme][at]!;
  // The top draws in on the sides that stand free; beside the first it runs in behind it.
  const left = cut === 'both' || (cut === 'start') !== dir.rtl;
  const right = cut === 'both' || !left;
  const first = cut === 'both';
  const id = `step-${scheme}-${cut}`;
  return (
    <View style={{ width, height }} {...decorative()}>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={first ? colors.surfaceRaised : colors.surface} />
            <Stop offset="1" stopColor={colors.background} />
          </LinearGradient>
        </Defs>
        <Path d={`M0,${TOP}L${left ? DEPTH : 0},0L${right ? width - DEPTH : width},0L${width},${TOP}Z`} fill={scheme === 'dark' ? (first ? '#3A4A52' : '#2E3C43') : '#FFFFFF'} />
        <Path d={`M0,${TOP}H${width}V${height}H0Z`} fill={`url(#${id})`} />
      </Svg>
      <View style={styles.number}>
        {place === 1 ? (
          <View style={styles.laurel}>
            <SvgXml xml={podiumLaurelSvg(LAUREL, metal)} width={LAUREL} height={(LAUREL * PODIUM_LAUREL_BOX.height) / PODIUM_LAUREL_BOX.width} />
          </View>
        ) : null}
        <Text style={[styles.numberText, { color: metal }]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
          {formatNumber(place, locale)}
        </Text>
      </View>
    </View>
  );
}

const LAUREL = 92;

const styles = StyleSheet.create({
  podium: { alignItems: 'flex-end', paddingHorizontal: layout.gutter },
  person: { alignItems: 'center', paddingHorizontal: spacing.xs, paddingBottom: spacing.sm },
  crown: { marginBottom: -9, zIndex: 1 },
  ring: { borderRadius: radii.pill, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  name: { alignSelf: 'stretch', marginTop: spacing.xs, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  self: { fontWeight: typography.weights.bold },
  xp: { alignItems: 'center', gap: 3 },
  xpText: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium, fontVariant: ['tabular-nums'] },
  nobody: { borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  emptyWords: { height: spacing.sm },
  skeletonName: { marginTop: spacing.sm },
  number: { position: 'absolute', left: 0, right: 0, top: TOP, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  laurel: { position: 'absolute' },
  numberText: { ...display(typography.sizes.title), fontWeight: typography.weights.bold },
});
