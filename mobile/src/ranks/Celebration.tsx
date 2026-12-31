import { useEffect, useEffectEvent, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Text } from '../theme/Text';
import { Pressable, ReachReset } from '../theme/Pressable';
import { display, sectionLabel } from '../theme/fonts';
import { radii, spacing, typography } from '../theme/tokens';
import { ConfettiBurst, GlowRing, PaleDisc, useCelebration } from '../theme/CelebrationParts';
import { Modal } from '../theme/Modal';
import { ScrollView } from '../theme/Scroll';
import { useI18n } from '../i18n/I18nContext';
import { FullStage } from '../leagues/Stage';
import { STAGE } from '../leagues/stagePalette';

/**
 * A moment on its own, on the rankings' green (a new division or tier, a first placement, a new league, a badge), in the app's
 * one sequence (theme/celebration.ts): the thing earned springs in, a ring widens, flecks fly, a haptic as it lands,
 * then the words. It is over in about a second and a half, and a tap on the art skips to the end; under Reduce Motion
 * it is a fade. One button continues, and system back closes it too.
 *
 * The haptic plays only when the person just did the thing: a moment shown rather than caused (a badge earned before
 * the app opened) stays still in the hand.
 */
export function Celebration({
  art,
  flecks,
  fleckColours,
  seed,
  kicker,
  title,
  subtitle,
  detail,
  note,
  beside,
  actions,
  announce,
  onClose,
  felt = true,
}: {
  /** The emblem or medallion, drawn at ~168pt. */
  art: ReactNode;
  /** How many flecks are thrown (0 for none). */
  flecks: number;
  fleckColours: string[];
  /** Keeps the same moment looking the same. */
  seed: number;
  /** "NEW TIER" */
  kicker: string;
  /** "Gir I" */
  title: string;
  /** "Hill" */
  subtitle?: string | null;
  /** What earned it: "+26 · you beat a higher-ranked player" */
  detail?: string | null;
  /** A line under it: the shield, a badge's tier. */
  note?: string | null;
  /** What came with it, small under the words. */
  beside?: ReactNode;
  /** Buttons; a Continue is the caller's to give. */
  actions: ReactNode;
  /** What a screen reader hears as it opens. */
  announce: string;
  onClose: () => void;
  /** False for a moment the person did not just cause (see above). */
  felt?: boolean;
}): React.JSX.Element {
  const { t } = useI18n();
  const { width, height } = useWindowDimensions();
  const moment = useCelebration({ feel: felt });
  const stage = Math.min(width, 420);
  const artSize = Math.min(stage, 300, Math.round(height * 0.32));

  // Said once, as it opens.
  const opened = useEffectEvent(() => AccessibilityInfo.announceForAccessibility?.(announce));
  useEffect(() => opened(), []);

  const scale = moment.plan.travel ? moment.art.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) : 1;
  const opacity = moment.art.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' });
  const lift = moment.plan.travel ? moment.details.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) : 0;

  return (
    // The scrim fades either way; under Reduce Motion the moment is that fade and nothing else.
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      {/* Drawn over the page, not beside its controls: their groups' caps stop here. */}
      <ReachReset>
        <FullStage style={styles.fill}>
          {/* Light at the top over the green, whatever the app's own scheme. */}
          <StatusBar style="light" />
          <ScrollView style={styles.fill} contentContainerStyle={styles.backdrop} alwaysBounceVertical={false} accessibilityViewIsModal>
            <View style={[styles.column, { maxWidth: 420 }]}>
              <Pressable
                onPress={moment.playing ? moment.skip : undefined}
                disabled={!moment.playing}
                // A skip while it plays; afterwards only the picture, not a nameless button.
                accessible={moment.playing}
                accessibilityRole={moment.playing ? 'button' : undefined}
                accessibilityLabel={moment.playing ? t('common.skip') : undefined}
                style={[styles.artStage, { width: stage, height: artSize }]}
              >
                <PaleDisc size={artSize * 0.92} />
                {moment.plan.travel ? <GlowRing progress={moment.ring} colour={STAGE.textSecondary} size={artSize * 0.75} /> : null}
                {moment.plan.travel ? (
                  <ConfettiBurst progress={moment.burst} count={flecks} seed={seed} colours={fleckColours} reach={Math.min(stage * 0.48, 190)} />
                ) : null}
                <Animated.View style={{ opacity, transform: [{ scale }] }}>{art}</Animated.View>
              </Pressable>
              <Animated.View style={[styles.words, { opacity: moment.details, transform: [{ translateY: lift }] }]}>
                <Text style={[sectionLabel, { color: STAGE.textSecondary }]}>{kicker}</Text>
                <Text style={styles.title} accessibilityRole="header">
                  {title}
                </Text>
                {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
                {detail ? (
                  <View style={styles.detail}>
                    <Text style={styles.detailText}>{detail}</Text>
                  </View>
                ) : null}
                {note ? <Text style={styles.note}>{note}</Text> : null}
                {beside}
                <View style={styles.actions}>{actions}</View>
              </Animated.View>
            </View>
          </ScrollView>
        </FullStage>
      </ReachReset>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // Centred where it fits; on a short phone or with large letters it scrolls.
  backdrop: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  column: { width: '100%', alignItems: 'center' },
  artStage: { alignItems: 'center', justifyContent: 'center' },
  words: { alignItems: 'center', alignSelf: 'stretch', gap: spacing.xs },
  title: { ...display(typography.sizes.title), color: STAGE.textPrimary, textAlign: 'center' },
  subtitle: { fontSize: typography.sizes.text, color: STAGE.textSecondary, textAlign: 'center' },
  detail: { marginTop: spacing.md, borderRadius: radii.pill, paddingHorizontal: spacing.md, paddingVertical: 6, backgroundColor: STAGE.controlTrack },
  detailText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, color: STAGE.textPrimary, textAlign: 'center' },
  note: { fontSize: typography.sizes.text, color: STAGE.textSecondary, textAlign: 'center', lineHeight: 21, marginTop: spacing.sm, maxWidth: 320 },
  actions: { alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.xl },
});
