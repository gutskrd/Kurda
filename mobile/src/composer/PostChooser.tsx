import { useCallback, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SvgXml } from 'react-native-svg';
import { POST_WAYS, postWaySvg, type PostWay } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useAccountGate } from '../auth/AccountGate';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import type { RootNavigation, RootStackParamList } from '../navigation/rootStack';
import { useParentalOff } from '../parental/supervision';
import { useAccountHeld } from '../reports/HeldNotice';
import { useDirection } from '../reports/direction';
import { springTo } from '../theme/animate';
import { BottomSheet } from '../theme/BottomSheet';
import { PressableScale, Rise } from '../theme/MotionParts';
import { entranceDelay } from '../theme/motion';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';

/**
 * The way into a new post from the "+": a sheet of three big tiles, take a photo, choose photos or write, each opening
 * the composer ready for it. Only an account may post, so a guest is offered one instead; a held account, or one a
 * parent has kept from posting, goes straight to the composer, which says why, as it did before the sheet.
 */

/** Each way's name and how the composer opens for it. */
const WAYS: Record<PostWay, { label: TranslationKey; params: NonNullable<RootStackParamList['Compose']> }> = {
  camera: { label: 'postCamera.take', params: { start: 'camera' } },
  photos: { label: 'postStart.photos', params: { pickPictures: true } },
  write: { label: 'postStart.write', params: { start: 'write' } },
};

/** The picture on a tile, and how far it hops while the tile is held. */
const ART = 72;
const HOP = -6;
/** Past this text size three tiles side by side leave a word no room, so they stack. */
const STACK_AT = 1.35;

/**
 * Opens the chooser, or what stands in its place for someone who may not post yet. Render `sheet` once on the screen
 * that has the "+".
 */
export function usePostChooser(): { open: () => void; sheet: React.JSX.Element } {
  const navigation = useNavigation<RootNavigation>();
  const { require } = useAccountGate();
  const held = useAccountHeld();
  const postsOff = useParentalOff('posts');
  const [showing, setShowing] = useState(false);

  const open = useCallback(() => {
    if (!require('post')) return;
    // The composer explains a hold or a parent's switch; three ways in that all end there would only delay it.
    if (held || postsOff) navigation.navigate('Compose');
    else setShowing(true);
  }, [require, held, postsOff, navigation]);

  const choose = useCallback(
    (way: PostWay) => {
      haptic('select');
      setShowing(false);
      navigation.navigate('Compose', WAYS[way].params);
    },
    [navigation],
  );

  const sheet = <PostChooserSheet visible={showing} onClose={() => setShowing(false)} onChoose={choose} />;
  return { open, sheet };
}

/** The sheet itself: the three ways in, side by side in reading order. */
export function PostChooserSheet({
  visible,
  onClose,
  onChoose,
}: {
  visible: boolean;
  onClose: () => void;
  onChoose: (way: PostWay) => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale >= STACK_AT;
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('composer.newTitle')} testID="post-chooser">
      <View style={[styles.ways, { flexDirection: stacked ? 'column' : dir.row }]}>
        {POST_WAYS.map((way, i) => (
          <Rise key={way} delay={reduce ? null : entranceDelay(i)} style={stacked ? undefined : styles.wayFlex}>
            <WayTile way={way} label={t(WAYS[way].label)} stacked={stacked} onPress={() => onChoose(way)} />
          </Rise>
        ))}
      </View>
    </BottomSheet>
  );
}

/** One big tile: its picture hops a little while held and lands again on release. */
function WayTile({ way, label, stacked, onPress }: { way: PostWay; label: string; stacked: boolean; onPress: () => void }): React.JSX.Element {
  const { colors, scheme } = useTheme();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const hop = useRef(new Animated.Value(0)).current;
  const xml = useMemo(() => postWaySvg({ way, dark: scheme === 'dark', size: ART }), [way, scheme]);
  const to = (value: number): void => {
    if (reduce) return;
    hop.stopAnimation();
    springTo(hop, value, 'bouncy').start();
  };
  return (
    <PressableScale
      onPress={onPress}
      onPressIn={() => to(1)}
      onPressOut={() => to(0)}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={`post-way-${way}`}
      style={[
        styles.tile,
        stacked ? { flexDirection: dir.row, justifyContent: 'flex-start' } : styles.tileTall,
        { backgroundColor: colors.controlTrack },
      ]}
    >
      <Animated.View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        aria-hidden
        style={{
          transform: [
            { translateY: hop.interpolate({ inputRange: [0, 1], outputRange: [0, HOP] }) },
            { scale: hop.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) },
          ],
        }}
      >
        <SvgXml xml={xml} width={ART} height={ART} />
      </Animated.View>
      <Text style={[styles.label, dir.text, { color: colors.textPrimary }, stacked ? styles.labelStacked : styles.labelCentred]}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  ways: { gap: spacing.sm, paddingBottom: spacing.sm },
  wayFlex: { flex: 1 },
  tile: { alignItems: 'center', gap: spacing.sm, borderRadius: radii.lg, padding: spacing.md },
  tileTall: { flex: 1, justifyContent: 'center', paddingHorizontal: spacing.sm },
  label: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  labelStacked: { flex: 1 },
  labelCentred: { textAlign: 'center' },
});
