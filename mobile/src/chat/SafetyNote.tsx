import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';

/** Where each kind of chat keeps the account that has put the note away. */
const SEEN_KEY = { dm: 'hevalo.chat-safety.dm.v1', group: 'hevalo.chat-safety.group.v1' } as const;

/**
 * A short word on staying safe at the top of the first conversation, and of the first group, someone under 18 opens:
 * contact details stay out of chats, and how to report and block. Put away once, it stays away on this phone for that
 * account and that kind of chat, as on the website.
 */
export function SafetyNote({ kind, store = deviceStore }: { kind: keyof typeof SEEN_KEY; store?: DeviceStore }): React.JSX.Element | null {
  const { user } = useAuth();
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const [state, setState] = useState<'deciding' | 'shown' | 'hidden'>('deciding');
  const userId = user?.id;
  const minor = user?.minor === true;

  useEffect(() => {
    if (!minor) return;
    let live = true;
    void store.get(SEEN_KEY[kind]).then(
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
  }, [minor, kind, store, userId]);

  if (!minor || state !== 'shown' || !userId) return null;
  const hide = (): void => {
    setState('hidden');
    // Nowhere to keep it means it is away until the app is opened again.
    void store.set(SEEN_KEY[kind], userId);
  };
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]} testID={`chat-safety-${kind}`}>
      <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
        {t('chat.safety.title')}
      </Text>
      <Text style={[styles.body, dir.text, { color: colors.textSecondary }]}>{t('chat.safety.body')}</Text>
      <View style={{ flexDirection: dir.row }}>
        <ClayButton label={t('chat.safety.ok')} variant="outline" size="compact" onPress={hide} testID="chat-safety-ok" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.xs,
    marginHorizontal: layout.gutter,
    marginTop: spacing.sm,
    borderRadius: radii.lg,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.ms,
  },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, lineHeight: 22 },
  body: { fontSize: typography.sizes.text, lineHeight: 22 },
});
