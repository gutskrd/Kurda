import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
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
 * Home's one invitation for someone who has not learned yet, as on the website: Hevalo leaning in at his window, what
 * lesson 1 is, and one button into it. A ✕ hides it for this account on this phone, with Undo, since the lesson always
 * waits in Learn; it goes by itself once a lesson is done (shared `homeRow`).
 */
export function FirstLessonCard({ onStart, store = deviceStore }: { onStart: () => void; store?: DeviceStore }): React.JSX.Element | null {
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

  if (state !== 'shown' || !userId) return null;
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
    <View style={[styles.card, { backgroundColor: colors.surface }]} testID="first-lesson">
      <View style={[styles.top, { flexDirection: dir.row }]}>
        <HevaloWindow size={WINDOW_H} flip={dir.rtl} style={styles.art} />
        <View style={[styles.words, { alignItems: dir.rtl ? 'flex-end' : 'flex-start' }]}>
          <Text maxFontSizeMultiplier={fontScaleCap.page} style={[styles.kicker, dir.text, { color: colors.accentText }]}>{t('home.first.kicker', { n: formatNumber(1, locale) })}</Text>
          <Text maxFontSizeMultiplier={fontScaleCap.page} style={[styles.title, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
            {t('home.first.title')}
          </Text>
          <Text maxFontSizeMultiplier={fontScaleCap.page} style={[styles.line, dir.text, { color: colors.textSecondary }]}>{t('home.first.line')}</Text>
        </View>
        <Pressable
          onPress={hide}
          accessibilityRole="button"
          accessibilityLabel={t('home.first.hide')}
          style={({ pressed }) => [styles.hide, { opacity: pressed ? pressedDim : 1 }]}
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
  top: { alignItems: 'flex-start', gap: spacing.ms },
  art: { alignSelf: 'center' },
  words: { flex: 1, minWidth: 0, gap: 2, alignSelf: 'center' },
  kicker: { fontSize: typography.sizes.text, lineHeight: 22, fontWeight: typography.weights.semibold },
  title: { fontSize: typography.sizes.text, lineHeight: 22, fontWeight: typography.weights.bold },
  line: { fontSize: typography.sizes.text, lineHeight: 22 },
  // A 16pt ✕ in a fingertip's target, pulled into the corner so it lines up with the padding.
  hide: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', marginTop: -spacing.sm, marginEnd: -spacing.sm },
});
