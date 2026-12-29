import { Fragment, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFontScale } from '../a11y/useFontScale';
import { Text } from '../theme/Text';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { statValue } from '../theme/fonts';
import { BottomSheet } from '../theme/BottomSheet';
import { Icon } from '../theme/Icon';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { SkeletonText } from '../theme/Skeleton';
import { useTheme } from '../theme/ThemeProvider';
import { fitted, fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { WordRuler } from '../theme/WordRuler';

/** The smallest the labels beside a face are drawn, as a share of their size on a phone with ordinary letters. */
const LEAST_LABEL = 0.6;

/**
 * The figures of a profile, laid out as on the website (web/src/profile/FullProfile.tsx): a row of them beside the
 * face, or split by hairlines inside a sheet, and the row that opens what only the owner sees.
 */

/** One figure and what it counts; a button where there is a page or a sheet behind it. */
export interface ProfileFact {
  key: string;
  label: string;
  /** Null while it loads. */
  value: string | null;
  /** Drawn before the figure, such as the streak's fire. */
  art?: ReactNode;
  /** How a screen reader says it, where the figure alone would not do ("12 days"). */
  spoken?: string;
  /** The whole number, where the figure is shortened ("5.2K"): what a screen reader says instead. */
  whole?: string;
  onPress?: () => void;
}

/**
 * Up to four figures in a row, the figure over its label. `head` is the row beside a face: large figures with no
 * hairlines, each shrinking to fit its share of the row rather than being cut; otherwise a hairline stands between each.
 */
export function ProfileFacts({ facts, head = false, testID }: { facts: readonly ProfileFact[]; head?: boolean; testID?: string }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const [room, setRoom] = useState(0);
  const [needs, setNeeds] = useState(0);
  const scale = Math.max(1, useFontScale({ max: fontScaleCap.fixedBox }));
  // The labels shrink together, never one beside another's full size; large letters give back what they grew by before a word
  // is cut. A phone rounds each word up to its next dot, so each has a point to spare: a hair too wide is cut as well.
  const between = spacing.sm * (facts.length - 1) + facts.length;
  const fit = head && room > 0 && needs > 0 ? Math.max(LEAST_LABEL / scale, Math.min(1, (room - between) / needs)) : 1;
  return (
    <View
      style={[styles.facts, head ? styles.factsHead : null, { flexDirection: dir.row }]}
      onLayout={head ? (e) => setRoom(e.nativeEvent.layout.width) : undefined}
      testID={testID}
    >
      {head ? (
        <WordRuler
          words={facts.map((fact) => fact.label)}
          style={styles.label}
          maxFontSizeMultiplier={fontScaleCap.fixedBox}
          onWidths={(widths) => setNeeds(widths.reduce((sum, width) => sum + Math.ceil(width), 0))}
        />
      ) : null}
      {facts.map((fact, i) => (
        <Fragment key={fact.key}>
          {i > 0 && !head ? <View style={[styles.divider, { backgroundColor: colors.separator }]} /> : null}
          <Fact fact={fact} head={head} fit={fit} />
        </Fragment>
      ))}
    </View>
  );
}

function Fact({ fact, head, fit }: { fact: ProfileFact; head: boolean; fit: number }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const body = (
    <>
      {fact.value === null ? (
        <SkeletonText size={head ? typography.sizes.title : typography.sizes.text} width={28} align="center" />
      ) : (
        <View style={[styles.figureRow, { flexDirection: dir.row }]}>
          {fact.art}
          <Text
            style={[head ? styles.figureHead : styles.figure, { color: colors.textPrimary }]}
            numberOfLines={1}
            maxFontSizeMultiplier={head ? fontScaleCap.fixedBox : undefined}
            adjustsFontSizeToFit={head}
            minimumFontScale={0.5}
          >
            {fact.value}
          </Text>
        </View>
      )}
      <Text
        style={[styles.label, { color: colors.textSecondary, fontSize: fitted(typography.sizes.text, fit) }]}
        numberOfLines={1}
        maxFontSizeMultiplier={head ? fontScaleCap.fixedBox : undefined}
      >
        {fact.label}
      </Text>
    </>
  );
  // "23 Friends", or the label first where the figure needs words of its own ("Streak, 6 days").
  const spoken = fact.spoken ? `${fact.label}, ${fact.spoken}` : `${fact.whole ?? fact.value ?? '—'} ${fact.label}`;
  // Beside a face each figure is as wide as it needs and the row shares out the rest, so "128K" never squeezes "Friends".
  const place = head ? [styles.fact, styles.factHead] : styles.fact;
  if (!fact.onPress) {
    return (
      <View style={place} accessible accessibilityLabel={spoken}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      onPress={fact.onPress}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      style={({ pressed }) => [place, pressed && { opacity: pressedDim }]}
    >
      {body}
    </Pressable>
  );
}

/**
 * What only the profile's owner sees, as one quiet row (a social app's dashboard): its title and that it is only
 * theirs, opening the whole of it in a sheet.
 */
export function OnlyYou({ title, children }: { title: string; children: ReactNode }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${t('profile.onlyYou')}`}
        testID="profile-yours"
        style={({ pressed }) => [styles.yoursRow, { flexDirection: dir.row, backgroundColor: colors.controlTrack, opacity: pressed ? pressedDim : 1 }]}
      >
        <View style={styles.yoursText}>
          <Text style={[styles.yoursTitle, dir.text, { color: colors.textPrimary }]} numberOfLines={2}>
            {title}
          </Text>
          <View style={[styles.onlyYou, { flexDirection: dir.row }]}>
            <Icon name="lock" size={12} tone="secondary" grows />
            <Text style={[styles.onlyYouText, { color: colors.textSecondary }]} numberOfLines={2}>
              {t('profile.onlyYou')}
            </Text>
          </View>
        </View>
        <View style={dir.flip}>
          <Icon name="chevron-right" size={16} tone="secondary" grows />
        </View>
      </Pressable>
      <BottomSheet visible={open} onClose={() => setOpen(false)} title={title} contentStyle={styles.yoursSheet}>
        {children}
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  facts: { alignSelf: 'stretch', alignItems: 'stretch' },
  factsHead: { justifyContent: 'space-between', gap: spacing.sm },
  divider: { width: StyleSheet.hairlineWidth, marginVertical: spacing.xs },
  fact: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2, paddingVertical: spacing.xs },
  factHead: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto' },
  figureRow: { alignItems: 'center', gap: 4, maxWidth: '100%' },
  figure: { ...statValue },
  figureHead: { flexShrink: 1, fontSize: typography.sizes.title, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  label: { fontSize: typography.sizes.text },
  yoursRow: { alignItems: 'center', gap: spacing.md, minHeight: 52, borderRadius: radii.lg, paddingHorizontal: spacing.md - 2, paddingVertical: spacing.sm },
  yoursText: { flex: 1, minWidth: 0, gap: 2 },
  yoursTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  onlyYou: { alignItems: 'center', gap: 4 },
  onlyYouText: { fontSize: typography.sizes.text },
  yoursSheet: { gap: spacing.md },
});
