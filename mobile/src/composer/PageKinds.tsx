import { StyleSheet, View } from 'react-native';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { Icon, type IconName } from '../theme/Icon';
import { heldDim, PressableScale } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { PRINT_WHITE } from '../letters/PaperPrint';
import { PRINT_FOOT, PRINT_SHARE } from './PostPrints';
import type { PageKind } from './usePostPaper';

/**
 * What a page of a post can be. A new page starts as what the last one is, and while nothing is on it the row over the
 * foot turns it into a photo, words or the post's poll. A page for a photo is an empty print until it has one.
 */

const KINDS: readonly { kind: PageKind; icon: IconName; label: TranslationKey }[] = [
  { kind: 'photo', icon: 'camera', label: 'roj.make.photo' },
  { kind: 'words', icon: 'pencil', label: 'postStart.write' },
  { kind: 'poll', icon: 'poll', label: 'postStart.poll' },
];

/** The kinds side by side, the page's own one filled. */
export function PageKinds({ kind, kinds, onKind }: { kind: PageKind; /** Those this page can be. */ kinds: readonly PageKind[]; onKind: (kind: PageKind) => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <View style={[styles.kinds, { flexDirection: dir.row }]} accessibilityRole="radiogroup" accessibilityLabel={t('composer.pages.kind')} testID="composer-kinds">
      {KINDS.filter((k) => kinds.includes(k.kind)).map(({ kind: one, icon, label }) => {
        const on = one === kind;
        const ink = on ? colors.chosenInk : colors.textPrimary;
        return (
          <Pressable
            key={one}
            onPress={() => {
              if (on) return;
              haptic('select');
              onKind(one);
            }}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={t(label)}
            style={({ pressed }) => [
              styles.kind,
              { backgroundColor: on ? colors.chosenFill : colors.controlTrack, borderColor: on ? colors.chosenEdge : 'transparent' },
              pressed && !on && heldDim,
            ]}
            testID={`composer-kind-${one}`}
          >
            <Icon name={icon} size={20} color={ink} />
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={fontScaleCap.fixedBox} style={[styles.word, { color: ink }]}>
              {t(label)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A page still without its photo: an empty print, with the ways to a photo on it. */
export function EmptyPrint({
  camera,
  onCamera,
  onRubiru,
  onLibrary,
}: {
  /** Whether the camera is offered. */
  camera: boolean;
  onCamera: () => void;
  /** The photo of both cameras, which has a page of its own. */
  onRubiru: () => void;
  onLibrary: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const ways = [
    ...(camera
      ? [
          { icon: 'camera' as const, label: t('postCamera.take'), onPress: onCamera, testID: 'composer-page-camera' },
          { icon: 'rubiru' as const, label: t('roj.make.rubiru'), onPress: onRubiru, testID: 'composer-page-rubiru' },
        ]
      : []),
    { icon: 'image' as const, label: t('postCamera.library'), onPress: onLibrary, testID: 'composer-page-library' },
  ];
  return (
    <View style={[styles.print, { backgroundColor: PRINT_WHITE, shadowColor: colors.textPrimary }]} testID="composer-empty-print">
      <View style={[styles.photo, { backgroundColor: colors.background }]}>
        {ways.map(({ icon, label, onPress, testID }) => (
          <PressableScale
            key={testID}
            onPress={() => {
              haptic('tap');
              onPress();
            }}
            accessibilityRole="button"
            accessibilityLabel={label}
            style={[styles.way, { flexDirection: dir.row, backgroundColor: colors.surfaceRaised }]}
            testID={testID}
          >
            <Icon name={icon} size={32} color={colors.accentText} />
            <Text maxFontSizeMultiplier={fontScaleCap.fixedBox} style={[styles.wayWord, dir.text, { color: colors.textPrimary }]}>
              {label}
            </Text>
          </PressableScale>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  kinds: { gap: spacing.sm, paddingHorizontal: spacing.ms, paddingBottom: spacing.xs },
  kind: { flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: spacing.xs, borderWidth: 2, borderRadius: radii.md },
  word: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  print: {
    alignSelf: 'center',
    width: `${PRINT_SHARE * 100}%`,
    marginVertical: spacing.sm,
    padding: spacing.ms,
    paddingBottom: PRINT_FOOT,
    borderRadius: radii.xs,
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
    transform: [{ rotate: '-1.4deg' }],
  },
  photo: { width: '100%', aspectRatio: 1, gap: spacing.ms, padding: spacing.md, justifyContent: 'center' },
  way: { flex: 1, alignItems: 'center', gap: spacing.ms, paddingVertical: spacing.xs, paddingHorizontal: spacing.md, borderRadius: radii.md },
  wayWord: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
