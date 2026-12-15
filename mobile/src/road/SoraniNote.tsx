import { useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { SORANI_ROAD_OPEN } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';
import type { RootNavigation } from '../navigation/rootStack';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';

const HIDDEN_KEY = 'hevalo.sorani-note.hidden.v1';

/**
 * Under the road of someone who asked for Soranî, while Soranî has no lesson road (shared `SORANI_ROAD_OPEN`): that
 * their lessons are Kurmancî meanwhile, and the ways into the Soranî that is ready, as on the website. Put away once,
 * it stays away on this phone for that account.
 */
export function SoraniNote({ store = deviceStore }: { store?: DeviceStore }): React.JSX.Element | null {
  const { user } = useAuth();
  const navigation = useNavigation<RootNavigation>();
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const [state, setState] = useState<'deciding' | 'shown' | 'hidden'>('deciding');
  const userId = user?.id;
  const asked = !SORANI_ROAD_OPEN && user?.road?.dialect === 'ckb';

  useEffect(() => {
    if (!asked) return;
    let live = true;
    void store.get(HIDDEN_KEY).then(
      (who) => {
        if (live) setState(who === userId ? 'hidden' : 'shown');
      },
      () => {
        if (live) setState('shown');
      },
    );
    return () => {
      live = false;
    };
  }, [asked, store, userId]);

  if (!asked || state !== 'shown' || !userId) return null;
  const hide = (): void => {
    haptic('tap');
    setState('hidden');
    // Nowhere to keep it means it is away until the app is opened again.
    void store.set(HIDDEN_KEY, userId);
  };
  const ways: { key: string; label: string; go: () => void }[] = [
    { key: 'letters', label: t('learn.sorani.letters'), go: () => navigation.navigate('Alphabet', { script: 'ckb' }) },
    { key: 'stories', label: t('learn.view.stories'), go: () => navigation.popTo('Tabs', { screen: 'Learn', params: { view: 'stories' } }) },
    { key: 'games', label: t('nav.games'), go: () => navigation.popTo('Tabs', { screen: 'Learn', params: { view: 'games' } }) },
  ];
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]} testID="sorani-note">
      <View style={[styles.top, { flexDirection: dir.row }]}>
        <View style={styles.words}>
          <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
            {t('learn.sorani.title')}
          </Text>
          <Text style={[styles.body, dir.text, { color: colors.textSecondary }]}>{t('learn.sorani.body')}</Text>
        </View>
        <Pressable
          onPress={hide}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          style={({ pressed }) => [styles.hide, { opacity: pressed ? pressedDim : 1 }]}
          testID="sorani-note-hide"
        >
          <Icon name="close" size={16} color={colors.textSecondary} />
        </Pressable>
      </View>
      {/* the ways out take the card's whole width, so all three sit on one line */}
      <View style={[styles.ways, { flexDirection: dir.row }]}>
        {ways.map((way) => (
          <Pressable
            key={way.key}
            onPress={() => {
              haptic('tap');
              way.go();
            }}
            accessibilityRole="link"
            style={({ pressed }) => [styles.way, { backgroundColor: colors.controlTrack, opacity: pressed ? pressedDim : 1 }]}
            testID={`sorani-note-${way.key}`}
          >
            <Text style={[styles.wayText, { color: colors.textPrimary }]}>{way.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm, borderRadius: radii.lg, paddingVertical: spacing.sm + 2, paddingHorizontal: spacing.ms },
  top: { alignItems: 'flex-start', gap: spacing.sm, marginEnd: -(spacing.ms - spacing.xs) },
  words: { flex: 1, minWidth: 0, gap: spacing.xs },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, lineHeight: 22 },
  body: { fontSize: typography.sizes.text, lineHeight: 22 },
  ways: { flexWrap: 'wrap', gap: spacing.sm },
  way: { minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', paddingHorizontal: spacing.md - 2, borderRadius: radii.pill },
  wayText: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium },
  // A 16pt ✕ in a fingertip's target.
  hide: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
});
