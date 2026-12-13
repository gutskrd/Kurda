import { useMemo, useRef } from 'react';
import { Animated, PanResponder, Platform, ScrollView, Share, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Svg, { G, Path, Rect } from 'react-native-svg';
import { FRIEND_CODE_INK, deerMarkPath, friendCodeDrawing, friendCodeText, friendCodeUrl } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { SITE_ORIGIN } from '../feed/api';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { useScreenBottomInset, useScreenTopInset } from '../navigation/tabBarLayout';
import { Avatar, ownAvatarUrl } from '../profile/Avatar';
import { atHandle } from '../profile/handle';
import { useDirection } from '../reports/direction';
import { releaseSpring } from '../theme/animate';
import { floating } from '../theme/floating';
import { display } from '../theme/fonts';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { DRAG_SLOP } from '../theme/motion';
import { heldDim } from '../theme/MotionParts';
import { usePageWidth } from '../theme/pageWidth';
import { Pressable, ReachReset } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';

/**
 * Your friend code, full screen: your face, name and handle over the code, large, for a friend's phone to scan. It holds
 * the short `/add/<id>` address (shared friend-code.ts), which opens your profile with its Add-friend button, so a
 * request meets the same rules as one sent from anywhere else. Shown only to an account that can be sent one.
 */

/** The card's padding round the code; the code fills the rest of the card's width. */
const CARD_PAD = spacing.lg;
/** The code is never drawn larger than this, so it stays a calm square with room round it on a large phone. */
const CODE_MAX = 320;
/** Your face over the code. */
const FACE = 64;
/** Everything on the page but the code, so on a short phone the whole card and both buttons fit without scrolling. */
const AROUND_CODE = 420;
/** The smallest the code is drawn, still far larger than a camera needs. */
const CODE_MIN = 200;

/** The code as both apps draw it, in its own ink on its own paper, so it scans whatever the phone's scheme. */
export function FriendCodeArt({ text, size, label }: { text: string; size: number; label: string }): React.JSX.Element {
  const art = useMemo(() => friendCodeDrawing(text), [text]);
  const { mark } = art;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} testID="friend-code-art">
      <Svg width={size} height={size} viewBox={`0 0 ${art.size} ${art.size}`}>
        <Path d={art.d} fill={FRIEND_CODE_INK.ink} />
        {mark ? (
          <G>
            <Rect x={mark.x} y={mark.y} width={mark.size} height={mark.size} rx={mark.radius} fill={FRIEND_CODE_INK.tile} />
            <Path d={deerMarkPath()} fill={FRIEND_CODE_INK.deer} transform={`translate(${mark.deer.x} ${mark.deer.y}) scale(${mark.deer.scale})`} />
          </G>
        ) : null}
      </Svg>
    </View>
  );
}

/**
 * Android has no page sheet to pull down, so there the page follows a downward drag and closes once let go past a quarter
 * of the screen or flicked. iOS's page sheet does this itself.
 */
function useDragDownToClose(onClose: () => void): { style: object; handlers: object } | null {
  const reduceMotion = useReducedMotion();
  const { height } = useWindowDimensions();
  const down = useRef(new Animated.Value(0)).current;
  const latest = useRef({ onClose, height, reduceMotion });
  latest.current = { onClose, height, reduceMotion };
  const pan = useRef(
    PanResponder.create({
      // Only a drag that is clearly downward claims the gesture, so the buttons still take their taps.
      onMoveShouldSetPanResponder: (_e, g) => g.dy > DRAG_SLOP && g.dy > Math.abs(g.dx) * 2,
      onPanResponderMove: (_e, g) => down.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_e, g) => {
        if (g.dy > latest.current.height / 4 || g.vy > 1) latest.current.onClose();
        else if (latest.current.reduceMotion) down.setValue(0);
        else releaseSpring(down, 0, 0).start();
      },
      onPanResponderTerminate: () => down.setValue(0),
    }),
  ).current;
  return Platform.OS === 'android' ? { style: { transform: [{ translateY: down }] }, handlers: pan.panHandlers } : null;
}

export function FriendCodeScreen({ onExit }: { onExit: () => void }): React.JSX.Element | null {
  const { user } = useAuth();
  const navigation = useNavigation<RootNavigation>();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const width = usePageWidth();
  const { height } = useWindowDimensions();
  const topInset = useScreenTopInset();
  const bottomInset = useScreenBottomInset(spacing.lg);
  const drag = useDragDownToClose(onExit);
  if (!user) return null;

  const name = user.displayName || user.username;
  const url = friendCodeUrl(SITE_ORIGIN, user.id);
  const code = Math.min(CODE_MAX, width - 2 * (layout.gutter + CARD_PAD), Math.max(CODE_MIN, height - AROUND_CODE));
  const share = (): void => void Share.share({ message: t('friendCode.shareMessage', { url }) }).catch(() => undefined);

  return (
    <ReachReset>
      <Animated.View style={[styles.screen, { backgroundColor: colors.background }, drag?.style]} {...(drag?.handlers ?? {})}>
        {/* The page sheet sits below the status bar on iOS; on Android the page is the whole screen. */}
        <View style={[styles.top, { flexDirection: dir.row, paddingTop: Platform.OS === 'ios' ? spacing.sm : topInset }]}>
          <Pressable
            onPress={onExit}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            // Alone at the top of the page: it answers 8 past every edge.
            reach="open"
            testID="friend-code-close"
            style={({ pressed }) => [styles.close, { backgroundColor: colors.controlTrack }, pressed && heldDim]}
          >
            <Icon name="close" size={22} color={colors.textSecondary} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={[styles.body, { paddingBottom: bottomInset }]} bounces={false}>
          {/* Dark ink on white paper in either scheme: a camera reads that best, and it is what a code looks like. */}
          <View style={[styles.card, floating.raised, { backgroundColor: FRIEND_CODE_INK.paper, borderColor: colors.separator, shadowColor: colors.softShadow }]}>
            <Avatar name={name} size={FACE} photoUrl={ownAvatarUrl(user)} />
            <Text style={[styles.name, { color: FRIEND_CODE_INK.ink }]} numberOfLines={1}>
              {name}
            </Text>
            <Text style={[styles.handle, { color: FRIEND_CODE_INK.soft }]} numberOfLines={1}>
              {atHandle(user.username)}
            </Text>
            <View style={styles.code}>
              <FriendCodeArt text={friendCodeText(url)} size={code} label={t('friendCode.codeOf', { name })} />
            </View>
            {/* Lines of even length, so a wrapped sentence never leaves one word alone under the code. */}
            <Text style={[styles.line, { color: FRIEND_CODE_INK.soft }]} textBreakStrategy="balanced" lineBreakStrategyIOS="push-out">
              {t('friendCode.scanToAdd')}
            </Text>
          </View>
          <View style={styles.actions}>
            <ClayButton label={t('friendCode.share')} icon="share" tone="primary" size="large" onPress={share} testID="friend-code-share" />
            <ClayButton
              label={t('friendCode.scan')}
              icon="scan"
              variant="outline"
              tone="primary"
              size="large"
              onPress={() => navigation.navigate('ScanCode')}
              testID="friend-code-scan"
            />
          </View>
        </ScrollView>
      </Animated.View>
    </ReachReset>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { justifyContent: 'flex-end', paddingHorizontal: layout.gutter },
  close: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  body: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: layout.gutter, paddingTop: spacing.md, gap: spacing.lg },
  card: {
    alignItems: 'center',
    width: '100%',
    maxWidth: CODE_MAX + 2 * CARD_PAD,
    paddingHorizontal: CARD_PAD,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
    borderRadius: radii.xl,
    borderWidth: StyleSheet.hairlineWidth,
  },
  name: { ...display(typography.sizes.title), marginTop: spacing.md, textAlign: 'center' },
  handle: { fontSize: typography.sizes.text, marginTop: spacing.xs, textAlign: 'center' },
  code: { marginTop: spacing.lg },
  line: { fontSize: typography.sizes.text, marginTop: spacing.md, textAlign: 'center' },
  actions: { width: '100%', maxWidth: CODE_MAX + 2 * CARD_PAD, gap: spacing.sm },
});
