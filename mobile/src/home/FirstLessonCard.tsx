import { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import greeting from '../../assets/greeting.webp';
import { MIN_TOUCH_TARGET, decorative } from '../a11y/a11y';
import { useAuth } from '../auth/AuthContext';
import { HevaloWindow } from '../characters/HevaloWindow';
import { haptic } from '../feedback/haptics';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Pressable } from '../theme/Pressable';
import { pressedDim } from '../theme/motion';
import { showSnack } from '../theme/snack';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';

const HIDDEN_KEY = 'hevalo.firstLesson.hidden';
/** How tall Hevalo's window is drawn beside the words, as on the website. */
const WINDOW_H = 96;

/**
 * Home's one invitation for someone who has not learned yet: what lesson 1 is and one button into it, `tall` under Hamo,
 * Xezo and Hevalo before a red kilim, and otherwise with Hevalo leaning in at his window beside the words. A ✕ hides it for
 * this account on this phone, with Undo, since the lesson always waits in Learn; it goes by itself once a lesson is done
 * (shared `homeRow`).
 */
export function FirstLessonCard({ onStart, tall = false, store = deviceStore }: { onStart: () => void; tall?: boolean; store?: DeviceStore }): React.JSX.Element | null {
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const [state, setState] = useState<'deciding' | 'shown' | 'hidden'>('deciding');
  const userId = user?.id;

  useEffect(() => {
    let live = true;
    void store.get(HIDDEN_KEY).then((who) => {
      if (live) setState(userId !== undefined && who === userId ? 'hidden' : 'shown');
    });
    return () => {
      live = false;
    };
  }, [store, userId]);

  if (state === 'hidden' || !userId) return null;
  const hide = (): void => {
    haptic('tap');
    setState('hidden');
    // Nowhere to keep it means it is away until the app is opened again.
    void store.set(HIDDEN_KEY, userId);
    showSnack({
      text: t('home.first.hidden'),
      action: {
        label: t('common.undo'),
        onPress: () => {
          setState('shown');
          void store.remove(HIDDEN_KEY);
        },
      },
    });
  };
  return (
    // It keeps its place until the phone has said whether it was hidden, so nothing under it jumps.
    <View style={[styles.card, { backgroundColor: colors.surface }, state === 'deciding' && styles.waits]} testID="first-lesson">
      {tall ? (
        <View style={styles.picture} testID="first-lesson-picture" {...decorative()}>
          <Image source={greeting} style={styles.fill} resizeMode="cover" />
        </View>
      ) : null}
      <View style={[styles.top, { flexDirection: dir.row }]}>
        {tall ? null : <HevaloWindow size={WINDOW_H} flip={dir.rtl} style={styles.art} />}
        <View style={[styles.words, { alignItems: dir.rtl ? 'flex-end' : 'flex-start' }]}>
          <Text maxFontSizeMultiplier={fontScaleCap.page} style={[styles.kicker, dir.text, { color: colors.accentText }]}>{t('home.first.kicker', { n: formatNumber(1, locale) })}</Text>
          <Text maxFontSizeMultiplier={fontScaleCap.page} style={[styles.title, tall && styles.large, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
            {t('home.first.title')}
          </Text>
          {tall ? <Text maxFontSizeMultiplier={fontScaleCap.page} style={[styles.line, dir.text, { color: colors.textSecondary }]}>{t('home.first.line')}</Text> : null}
        </View>
        <Pressable
          onPress={hide}
          accessibilityRole="button"
          accessibilityLabel={t('home.first.hide')}
          style={({ pressed }) => [styles.hide, tall && [styles.corner, dir.rtl ? { left: 0 } : { right: 0 }], { opacity: pressed ? pressedDim : 1 }]}
          testID="first-lesson-hide"
        >
          <Icon name="close" size={16} color={colors.textSecondary} />
        </Pressable>
      </View>
      <ClayButton label={t('home.first.go')} tone="primary" onPress={onStart} testID="first-lesson-go" />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md, padding: spacing.md, borderRadius: radii.lg, marginBottom: spacing.md },
  waits: { opacity: 0 },
  fill: { width: '100%', height: '100%' },
  picture: { aspectRatio: 9 / 5, borderRadius: radii.lg, overflow: 'hidden' },
  top: { alignItems: 'flex-start', gap: spacing.ms },
  art: { alignSelf: 'center' },
  words: { flex: 1, minWidth: 0, gap: 2, alignSelf: 'center' },
  kicker: { fontSize: typography.sizes.text, lineHeight: 22, fontWeight: typography.weights.semibold },
  title: { fontSize: typography.sizes.text, lineHeight: 22, fontWeight: typography.weights.bold },
  large: { fontSize: typography.sizes.title, lineHeight: 34 },
  line: { fontSize: typography.sizes.text, lineHeight: 22 },
  // Beside the short first line, so the words under it have the card's width.
  corner: { position: 'absolute', top: 0 },
  // A 16pt ✕ in a fingertip's target, pulled into the corner so it lines up with the padding.
  hide: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', marginTop: -spacing.sm, marginEnd: -spacing.sm },
});
