import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { deviceStore } from '../keyboard/deviceStore';
import { useDirection } from '../reports/direction';
import { SheetScrollView } from '../theme/BottomSheet';
import { display } from '../theme/fonts';
import { ClayButton } from '../theme/glass';
import { Icon, type IconName } from '../theme/Icon';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, spacing, typography } from '../theme/tokens';
import { GiftBox } from './art';
import { pickerStyles } from './pickerStyles';

const KEY = 'hevalo_gift_hello_v1';

/** Whether this device has shown what a gift on a post is; null until it is known. */
export function useGiftHello(asked: boolean): { met: boolean | null; meet: () => void } {
  const [met, setMet] = useState<boolean | null>(asked ? null : true);
  const [reading, setReading] = useState(false);
  if (asked && !reading) {
    setReading(true);
    void deviceStore.get(KEY).then((seen) => setMet(seen !== null));
  }
  const meet = (): void => {
    setMet(true);
    void deviceStore.set(KEY, '1');
  };
  return { met, meet };
}

/** A giver who is not known to be an adult is named to their friends alone (`giftSenderShownSql`). */
const points = (adult: boolean): readonly { icon: IconName; says: TranslationKey }[] => [
  { icon: 'heart', says: 'gift.hello.love' },
  { icon: 'eye', says: adult ? 'gift.hello.shown' : 'gift.hello.shownFriends' },
  { icon: 'coin', says: 'gift.hello.pay' },
];

/**
 * Before the first gift on a post: what it is for, who sees it and how it is paid, each a picture and a few words, and
 * that its writer is given the gift and no money.
 */
export function GiftHello({ name, onGo }: { name: string; onGo: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const { user } = useAuth();
  // On a short phone the box gives way, so all three points stand in sight.
  const short = useWindowDimensions().height < 700;
  return (
    <>
      <SheetScrollView contentContainerStyle={[styles.body, short && styles.close]} testID="gift-hello">
        <GiftBox size={short ? BOX / 2 : BOX} tier="rare" motion="idle" style={styles.box} />
        <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
          {t('gift.hello.title')}
        </Text>
        <View style={[styles.points, short && styles.close]}>
          {points(user?.knownAdult === true).map((point) => (
            <View key={point.says} style={[styles.point, { flexDirection: dir.row }]}>
              <Icon name={point.icon} size={28} color={colors.textPrimary} />
              <Text style={[styles.says, dir.text, { color: colors.textPrimary }]}>{t(point.says)}</Text>
            </View>
          ))}
        </View>
      </SheetScrollView>
      <View style={pickerStyles.footer}>
        <ClayButton label={t('gift.picker.pick')} icon="gift" tone="primary" size="large" onPress={onGo} />
        <Text style={[pickerStyles.note, pickerStyles.center, { color: colors.textSecondary }]}>{t('gift.hello.note', { name })}</Text>
      </View>
    </>
  );
}

const BOX = 132;

const styles = StyleSheet.create({
  body: { paddingHorizontal: layout.gutter, paddingBottom: spacing.md, gap: spacing.md },
  close: { gap: spacing.sm, paddingVertical: 0 },
  box: { alignSelf: 'center' },
  title: { ...display(typography.sizes.title), textAlign: 'center' },
  points: { gap: spacing.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.sm },
  point: { alignItems: 'center', gap: spacing.md },
  says: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
