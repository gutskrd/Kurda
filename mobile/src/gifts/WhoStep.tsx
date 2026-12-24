import { StyleSheet, View } from 'react-native';
import { MAX_GIFT_RECIPIENTS } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { SheetScrollView } from '../theme/BottomSheet';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { Skeleton } from '../theme/Skeleton';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import type { GiftFriend } from './pickerRules';
import { pickerStyles } from './pickerStyles';

/** The gift picker's first step in a group: which of your friends among the members the gift goes to. */
export function WhoStep({
  friends,
  chosen,
  onChange,
  onNext,
}: {
  friends: GiftFriend[] | null;
  chosen: string[];
  onChange: (ids: string[]) => void;
  onNext: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  // Risen at once, with the people still being read: rows in their shape rather than a screen held dark.
  if (friends === null) {
    return (
      <View style={pickerStyles.body} accessibilityLabel={t('common.loading')} testID="gift-who-loading">
        {[0, 1, 2].map((i) => (
          <View key={i} style={[styles.whoSkeleton, { flexDirection: dir.row }]}>
            <Skeleton width={32} height={32} radius={radii.pill} />
            <Skeleton width={i === 1 ? '40%' : '55%'} height={14} radius={radii.xs} />
          </View>
        ))}
      </View>
    );
  }
  if (friends.length === 0) {
    return (
      <View style={pickerStyles.body}>
        <Text style={[pickerStyles.note, dir.text, { color: colors.textSecondary }]}>{t('gift.picker.noFriendsHere')}</Text>
        <Text style={[pickerStyles.note, dir.text, { color: colors.textSecondary }]}>{t('gift.picker.onlyFriends')}</Text>
      </View>
    );
  }
  const pickable = friends.slice(0, MAX_GIFT_RECIPIENTS).map((f) => f.userId);
  const hint = friends.length > MAX_GIFT_RECIPIENTS ? t('gift.picker.max', { max: MAX_GIFT_RECIPIENTS }) : t('gift.picker.onlyFriends');
  const all = pickable.every((id) => chosen.includes(id)) && chosen.length === pickable.length;
  const toggle = (id: string): void => {
    if (chosen.includes(id)) onChange(chosen.filter((c) => c !== id));
    else if (chosen.length < MAX_GIFT_RECIPIENTS) onChange([...chosen, id]);
  };
  return (
    <>
      <SheetScrollView contentContainerStyle={pickerStyles.body}>
        <Text style={[styles.lead, dir.text, { color: colors.textPrimary }]}>{t('gift.picker.who')}</Text>
        <Text style={[pickerStyles.note, dir.text, { color: colors.textSecondary }]}>{hint}</Text>
        <CheckRow
          label={t('gift.picker.selectAll')}
          checked={all}
          onPress={() => onChange(all ? [] : pickable)}
          strong
        />
        {friends.map((f) => (
          <CheckRow
            key={f.userId}
            label={f.name}
            checked={chosen.includes(f.userId)}
            disabled={!chosen.includes(f.userId) && chosen.length >= MAX_GIFT_RECIPIENTS}
            onPress={() => toggle(f.userId)}
            avatar={<Avatar name={f.name} size={32} photoUrl={f.avatarUrl ?? undefined} />}
          />
        ))}
      </SheetScrollView>
      <View style={pickerStyles.footer}>
        <ClayButton label={t('gift.picker.next')} tone="primary" size="large" disabled={chosen.length === 0} whyDisabled={t('press.why.friendFirst')} onPress={onNext} />
      </View>
    </>
  );
}

function CheckRow({
  label,
  checked,
  onPress,
  disabled = false,
  strong = false,
  avatar,
}: {
  label: string;
  checked: boolean;
  onPress: () => void;
  disabled?: boolean;
  strong?: boolean;
  avatar?: React.ReactNode;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="checkbox"
      // Aria-* as well as the state object: react-native-web reads only these.
      accessibilityState={{ checked, disabled }}
      aria-checked={checked}
      aria-disabled={disabled}
      accessibilityLabel={label}
      style={({ pressed }) => [styles.checkRow, { flexDirection: dir.row, opacity: disabled ? 0.45 : pressed ? pressedDim : 1 }]}
    >
      {avatar}
      <Text
        style={[styles.checkLabel, dir.text, { color: colors.textPrimary, fontWeight: strong ? typography.weights.semibold : typography.weights.regular }]}
        numberOfLines={1}
      >
        {label}
      </Text>
      <View
        style={[
          styles.box,
          { borderColor: checked ? colors.primary : colors.textSecondary, backgroundColor: checked ? colors.primary : 'transparent' },
        ]}
      >
        {checked ? <Icon name="check" size={14} color={colors.textOnPrimary} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  whoSkeleton: { alignItems: 'center', gap: spacing.md, minHeight: 44 },
  lead: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  checkRow: { alignItems: 'center', gap: spacing.md, minHeight: 52, paddingVertical: spacing.xs },
  checkLabel: { flex: 1, fontSize: typography.sizes.text },
  box: { width: 24, height: 24, borderRadius: radii.xs, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
